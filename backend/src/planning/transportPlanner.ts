import type { TransportPlan, Vehicle, RoadClosure, DailyTripPlan, VehicleTrip, ExtractedFact } from '@contracts/types';

/**
 * Transport Planning Module
 * Deterministic calculations for vehicle trips, road closures, cargo allocation
 */
export function planTransport(facts: ExtractedFact[], foodPlan: any, medicalPlan: any): TransportPlan {
  const transportFacts = facts.filter(f => f.type === 'transport_info' && !f.isStale && !f.isConflicting);
  const roadFacts = facts.filter(f => f.type === 'road_status' && !f.isStale && !f.isConflicting);

  // Build vehicles from facts
  const vehicles: Vehicle[] = [];
  for (const fact of transportFacts) {
    const data = fact.data as Record<string, any>;
    if (data.vehicles && Array.isArray(data.vehicles)) {
      for (const v of data.vehicles) {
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

  // Default vehicles from sample if none extracted
  if (vehicles.length === 0) {
    vehicles.push(
      { id: 'vehicle-truck-1', type: 'truck', capacityKg: 1000, costPerTrip: 18000, hasGenerator: false, hasColdBox: false, accessibleCamps: ['Govt Girls School', 'Community Hall'] },
      { id: 'vehicle-truck-2', type: 'truck', capacityKg: 1000, costPerTrip: 18000, hasGenerator: false, hasColdBox: false, accessibleCamps: ['Govt Girls School', 'Community Hall'] },
      { id: 'vehicle-pickup-1', type: 'pickup', capacityKg: 600, costPerTrip: 8000, hasGenerator: false, hasColdBox: false, accessibleCamps: ['Govt Girls School', 'Community Hall', 'BHU grounds'] },
      { id: 'vehicle-van-1', type: 'van', capacityKg: 300, costPerTrip: 10000, hasGenerator: true, hasColdBox: true, accessibleCamps: ['Govt Girls School', 'Community Hall', 'BHU grounds'] }
    );
  }

  // Road closures
  const roadClosures: RoadClosure[] = roadFacts.map(fact => {
    const data = fact.data as Record<string, any>;
    return {
      location: data.location || 'Unknown',
      description: data.reason || fact.rawText,
      affectedVehicleTypes: data.affectedVehicleTypes || ['truck'],
      source: fact.source,
      date: fact.date,
    };
  });

  // Plan daily trips for 5 days
  const dailyTrips: DailyTripPlan[] = [];
  const days = 5;
  let totalCost = 0;

  for (let day = 1; day <= days; day++) {
    const date = `2026-11-${19 + day}`; // 20-24 Nov

    // Food trips - use trucks primarily
    const foodTrips = planFoodTrips(vehicles, foodPlan.deliverySchedule[day - 1]?.rationKg || 0, roadClosures);
    // Medical trips - use van with cold box/generator
    const medicalTrips = planMedicalTrips(vehicles, medicalPlan.dailySchedule[day - 1]?.medicineDeliveries || [], roadClosures);
    // Shelter trips (bedding kits) - day 1 only
    const shelterTrips = day === 1 ? planShelterTrips(vehicles, roadClosures) : [];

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

  const constraints: string[] = [
    'Trucks cannot cross Dhok Bridge (road closure from Driver message)',
    'BHU grounds accessible only by pickup and van',
    'Vaccines and insulin require van with generator and cold box',
    'Weight limits must be respected for each vehicle',
  ];

  return {
    vehicles,
    roadClosures,
    dailyTrips,
    totalCost,
    constraints,
  };
}

function planFoodTrips(vehicles: Vehicle[], rationKg: number, roadClosures: RoadClosure[]): VehicleTrip[] {
  const trips: VehicleTrip[] = [];
  let remainingKg = rationKg;

  // Use trucks first (highest capacity)
  const trucks = vehicles.filter(v => v.type === 'truck' && canAccessCamp(v, 'Govt Girls School', roadClosures));
  for (const truck of trucks) {
    if (remainingKg <= 0) break;
    const load = Math.min(truck.capacityKg, remainingKg);
    trips.push({
      vehicleId: truck.id,
      vehicleType: 'truck',
      from: 'Warehouse',
      to: 'Govt Girls School',
      cargoType: 'food',
      cargoWeightKg: load,
      cost: truck.costPerTrip,
    });
    remainingKg -= load;
  }

  // Use pickup for remainder
  const pickups = vehicles.filter(v => v.type === 'pickup' && canAccessCamp(v, 'Community Hall', roadClosures));
  for (const pickup of pickups) {
    if (remainingKg <= 0) break;
    const load = Math.min(pickup.capacityKg, remainingKg);
    trips.push({
      vehicleId: pickup.id,
      vehicleType: 'pickup',
      from: 'Warehouse',
      to: 'Community Hall',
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

function planShelterTrips(vehicles: Vehicle[], roadClosures: RoadClosure[]): VehicleTrip[] {
  const trips: VehicleTrip[] = [];
  const camps = ['Govt Girls School', 'Community Hall', 'BHU grounds'];

  // Use trucks for bedding kits to accessible camps
  const trucks = vehicles.filter(v => v.type === 'truck');
  for (const camp of camps) {
    const accessibleTrucks = trucks.filter(t => canAccessCamp(t, camp, roadClosures));
    if (accessibleTrucks.length > 0) {
      const truck = accessibleTrucks[0];
      trips.push({
        vehicleId: truck.id,
        vehicleType: 'truck',
        from: 'Warehouse',
        to: camp,
        cargoType: 'shelter',
        cargoWeightKg: 500, // Bedding kits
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
      // Check if this closure affects the route to this camp
      if (campName === 'BHU grounds' && closure.location.includes('Dhok Bridge')) {
        return false; // Trucks blocked from BHU
      }
    }
  }
  return vehicle.accessibleCamps.includes(campName) || vehicle.accessibleCamps.length === 0;
}