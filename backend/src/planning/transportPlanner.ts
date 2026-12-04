import type { TransportPlan, Vehicle, RoadClosure, DailyTripPlan, VehicleTrip, ExtractedFact } from '../contracts';

/**
 * Transport Planning Module
 * Deterministic calculations for vehicle trips, road closures, cargo allocation
 */
export function planTransport(facts: ExtractedFact[], foodPlan: any, medicalPlan: any, campNames: string[] = []): TransportPlan {
  const transportFacts = facts.filter(f => f.type === 'transport_info' && !f.isStale && !f.isConflicting);
  const roadFacts = facts.filter(f => f.type === 'road_status' && !f.isStale && !f.isConflicting);

  // Build vehicles from facts
  const vehicles: Vehicle[] = [];
  for (const fact of transportFacts) {
    const data = fact.data as Record<string, any>;
    if (data.vehicles && Array.isArray(data.vehicles)) {
      for (const v of data.vehicles) {
        const count = Math.max(1, Number(v.count) || 1);
        for (let index = 0; index < count; index++) {
          vehicles.push({
            id: `vehicle-${v.type}-${vehicles.length}`,
            type: v.type,
            capacityKg: v.capacityKg,
            costPerTrip: v.costPerTrip,
            hasGenerator: v.hasGenerator || false,
            hasColdBox: v.hasColdBox || false,
            accessibleCamps: v.accessibleCamps || [],
          });
        }
      }
    } else if (data.type) {
      // Single vehicle entry
      vehicles.push({
        id: `vehicle-${data.type}-${vehicles.length}`,
        type: data.type,
        capacityKg: data.capacityKg || 0,
        costPerTrip: data.costPerTrip || 0,
        hasGenerator: data.hasGenerator || false,
        hasColdBox: data.hasColdBox || false,
        accessibleCamps: data.accessibleCamps || [],
      });
    }
  }

  // Road closures
  const roadClosures: RoadClosure[] = roadFacts.map(fact => {
    const data = fact.data as Record<string, any>;
    return {
      location: data.location || 'Unknown',
      description: fact.rawText || data.reason || '',
      affectedVehicleTypes: data.affectedVehicleTypes || ['truck'],
      source: fact.source,
      date: fact.date,
    };
  });

  // Plan trips for the operation window represented by the schedules.
  const dailyTrips: DailyTripPlan[] = [];
  const days = Math.max(foodPlan.deliverySchedule?.length || 0, medicalPlan.dailySchedule?.length || 0);
  let totalCost = 0;

  for (let day = 1; day <= days; day++) {
    const date = foodPlan.deliverySchedule?.[day - 1]?.date || medicalPlan.dailySchedule?.[day - 1]?.date || '';

    // Food trips - use trucks primarily
    const foodTrips = planFoodTrips(vehicles, foodPlan.deliverySchedule?.[day - 1]?.rationKg || 0, roadClosures, campNames);
    // Medical trips - use van with cold box/generator
    const medicalTrips = planMedicalTrips(vehicles, medicalPlan.dailySchedule[day - 1]?.medicineDeliveries || [], roadClosures);
    // Shelter trips (bedding kits) - day 1 only
    const shelterTrips = day === 1 ? planShelterTrips(vehicles, roadClosures, campNames) : [];

    const dayCost = [...foodTrips, ...medicalTrips, ...shelterTrips].reduce((sum, t) => sum + t.cost, 0);
    totalCost += dayCost;

    dailyTrips.push({
      day,
      date,
      foodTrips,
      medicalTrips,
      shelterTrips,
    });
  }

  const constraints: string[] = [];
  if (vehicles.length === 0) constraints.push('No vehicles available');
  if (roadClosures.length > 0) constraints.push(...roadClosures.map(closure => `Restriction: ${closure.location} — ${closure.description}`));
  if (medicalPlan.dailySchedule?.some((day: any) => day.medicineDeliveries?.length > 0) && !vehicles.some(v => v.type === 'van' && v.hasGenerator && v.hasColdBox)) {
    constraints.push('Medical deliveries require a van with generator and cold box');
  }
  if (foodPlan.deliverySchedule?.some((day: any) => day.rationKg > 0) && !vehicles.some(v => v.capacityKg > 0)) {
    constraints.push('Food deliveries cannot be scheduled without vehicle capacity');
  }

  return {
    vehicles,
    roadClosures,
    dailyTrips,
    totalCost,
    constraints,
  };
}

function planFoodTrips(vehicles: Vehicle[], rationKg: number, roadClosures: RoadClosure[], campNames: string[]): VehicleTrip[] {
  const trips: VehicleTrip[] = [];
  let remainingKg = rationKg;
  const primaryCamp = campNames[0] || '';
  const secondaryCamp = campNames[1] || primaryCamp;
  if (!primaryCamp) return trips;

  // Use trucks first (highest capacity)
  const trucks = vehicles.filter(v => v.type === 'truck' && canAccessCamp(v, primaryCamp, roadClosures));
  for (const truck of trucks) {
    if (remainingKg <= 0) break;
    const load = Math.min(truck.capacityKg, remainingKg);
    trips.push({
      vehicleId: truck.id,
      vehicleType: 'truck',
      from: 'Warehouse',
      to: primaryCamp,
      cargoType: 'food',
      cargoWeightKg: load,
      cost: truck.costPerTrip,
    });
    remainingKg -= load;
  }

  // Use pickup for remainder
  const pickups = vehicles.filter(v => v.type === 'pickup' && canAccessCamp(v, secondaryCamp, roadClosures));
  for (const pickup of pickups) {
    if (remainingKg <= 0) break;
    const load = Math.min(pickup.capacityKg, remainingKg);
    trips.push({
      vehicleId: pickup.id,
      vehicleType: 'pickup',
      from: 'Warehouse',
      to: secondaryCamp,
      cargoType: 'food',
      cargoWeightKg: load,
      cost: pickup.costPerTrip,
    });
    remainingKg -= load;
  }

  return trips;
}

function planMedicalTrips(vehicles: Vehicle[], medicineDeliveries: VehicleTrip[], roadClosures: RoadClosure[]): VehicleTrip[] {
  // Van with generator and cold box for medical
  const van = vehicles.find(v => v.type === 'van' && v.hasGenerator && v.hasColdBox);
  if (!van) return [];

  const trips: VehicleTrip[] = [];
  for (const delivery of medicineDeliveries) {
    if (canAccessCamp(van, delivery.to, roadClosures)) {
      trips.push({
        vehicleId: van.id,
        vehicleType: 'van',
        from: delivery.from,
        to: delivery.to,
        cargoType: 'medical',
        cargoWeightKg: delivery.cargoWeightKg,
        cost: van.costPerTrip,
      });
    }
  }
  return trips;
}

function planShelterTrips(vehicles: Vehicle[], roadClosures: RoadClosure[], campNames: string[]): VehicleTrip[] {
  const trips: VehicleTrip[] = [];

  // Use trucks for bedding kits to accessible camps
  const trucks = vehicles.filter(v => v.type === 'truck');
  for (const camp of campNames) {
    const accessibleTrucks = trucks.filter(t => canAccessCamp(t, camp, roadClosures));
    if (accessibleTrucks.length > 0) {
      const truck = accessibleTrucks[0];
      trips.push({
        vehicleId: truck.id,
        vehicleType: 'truck',
        from: 'Warehouse',
        to: camp,
        cargoType: 'shelter',
        cargoWeightKg: 0,
        cost: truck.costPerTrip,
      });
    }
  }

  return trips;
}

function canAccessCamp(vehicle: Vehicle, campName: string, roadClosures: RoadClosure[]): boolean {
  // Check if vehicle type is blocked by any road closure
  for (const closure of roadClosures) {
    if (closure.affectedVehicleTypes.includes(vehicle.type)) {
      if (closure.description.toLowerCase().includes(campName.toLowerCase())) return false;
    }
  }
  return vehicle.accessibleCamps.includes(campName) || vehicle.accessibleCamps.length === 0;
}
