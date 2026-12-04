import type { MedicalPlan, DoctorAvailability, ColdChainRequirement, MedicalDailySchedule, DoctorShift, VehicleTrip, ExtractedFact } from '../contracts';
import { dateForDay, getOperationWindow } from './dateUtils';

/**
 * Medical Planning Module
 * Deterministic calculations for medicine costs, doctor schedules, cold chain
 */
export function planMedical(facts: ExtractedFact[], totalPeople: number): MedicalPlan {
  const medicalFacts = facts.filter(f => f.type === 'medical_info' && !f.isStale && !f.isConflicting);
  const costFacts = facts.filter(f => ['budget_info', 'medical_info'].includes(f.type) && !f.isStale && !f.isConflicting);

  let medicinePackCostPerPerson = 0;
  for (const fact of costFacts) {
    const data = fact.data as Record<string, any>;
    if (data.medicinePackCost) {
      medicinePackCostPerPerson = data.medicinePackCost;
    }
  }

  const totalMedicineCost = totalPeople * medicinePackCostPerPerson;

  // Doctors from facts
  const doctors: DoctorAvailability[] = [];
  for (const fact of medicalFacts) {
    const data = fact.data as Record<string, any>;
    if (data.doctor) {
      doctors.push({
        name: data.doctor,
        availableUntil: data.availableUntil || '',
        camps: Array.isArray(data.camps) ? data.camps : [],
        specialties: Array.isArray(data.specialties) ? data.specialties : [],
      });
    }
  }

  const coldChainRequirements = getColdChainRequirements(medicalFacts);

  // Vaccine/insulin needs (estimate)
  const vaccineInsulinNeeds = coldChainRequirements.reduce((sum, c) => sum + c.quantity, 0);

  const { startDate, days } = getOperationWindow(facts);
  const dailySchedule: MedicalDailySchedule[] = [];
  const camps = facts
    .filter(f => f.type === 'camp_info' && !f.isStale && !f.isConflicting)
    .map(f => String((f.data as Record<string, any>).name || ''))
    .filter(Boolean);

  for (let day = 1; day <= days; day++) {
    const date = dateForDay(startDate, day - 1);
    const doctorShifts: DoctorShift[] = [];

    for (const doctor of doctors) {
      for (const camp of camps) {
        doctorShifts.push({
          doctorName: doctor.name,
          campId: camp,
        startTime: '',
          endTime: doctor.availableUntil,
        });
      }
    }

    // Medicine deliveries - van with cold box
    const medicineDeliveries: VehicleTrip[] = camps.map(camp => ({
      vehicleId: 'required-cold-chain-van',
      vehicleType: 'van',
      from: 'Medical Warehouse',
      to: camp,
      cargoType: 'medical',
      cargoWeightKg: 0,
      cost: 0,
    }));

    dailySchedule.push({
      day,
      date,
      doctorShifts,
      medicineDeliveries,
    });
  }

  const constraints: string[] = [`Total people: ${totalPeople}, total medicine cost: Rs ${totalMedicineCost}`];
  if (medicinePackCostPerPerson <= 0) constraints.push('Medicine pack cost unavailable');
  if (doctors.length === 0) constraints.push('Doctor availability unavailable');
  if (coldChainRequirements.length === 0) constraints.push('No cold-chain requirements provided');

  return {
    totalPeople,
    medicinePackCostPerPerson,
    totalMedicineCost,
    doctors,
    coldChainRequirements,
    vaccineInsulinNeeds,
    dailySchedule,
    constraints,
  };
}

function getColdChainRequirements(facts: ExtractedFact[]): ColdChainRequirement[] {
  const requirements: ColdChainRequirement[] = [];
  for (const fact of facts) {
    const data = fact.data as Record<string, any>;
    if (!data.coldChainRequired && !data.requiresGenerator && !data.requiresColdBox) continue;
    const items = Array.isArray(data.items) && data.items.length > 0 ? data.items : ['medical supplies'];
    for (const item of items) {
      requirements.push({
        item: String(item),
        quantity: Number(data.quantity ?? 0),
        requiresGenerator: data.requiresGenerator !== false,
        requiresColdBox: data.requiresColdBox !== false,
        transportVehicleType: 'van',
      });
    }
  }
  return requirements;
}
