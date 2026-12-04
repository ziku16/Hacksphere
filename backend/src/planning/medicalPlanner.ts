import type { MedicalPlan, DoctorAvailability, ColdChainRequirement, MedicalDailySchedule, DoctorShift, VehicleTrip, ExtractedFact } from '@contracts/types';

/**
 * Medical Planning Module
 * Deterministic calculations for medicine costs, doctor schedules, cold chain
 */
export function planMedical(facts: ExtractedFact[], totalPeople: number): MedicalPlan {
  const medicalFacts = facts.filter(f => f.type === 'medical_info' && !f.isStale && !f.isConflicting);
  const budgetFacts = facts.filter(f => f.type === 'budget_info' && !f.isStale && !f.isConflicting);

  // Medicine pack cost: Rs 350 per person (Finance)
  let medicinePackCostPerPerson = 350;
  for (const fact of budgetFacts) {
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
        availableUntil: data.availableUntil || '18:00',
        camps: data.camps || ['All camps'],
        specialties: data.specialties || ['General'],
      });
    }
  }

  // Default Dr Sana if not in facts
  if (doctors.length === 0) {
    doctors.push({
      name: 'Dr Sana',
      availableUntil: '18:00',
      camps: ['All camps'],
      specialties: ['General', 'Vaccination'],
    });
  }

  // Cold chain requirements
  const coldChainRequirements: ColdChainRequirement[] = [
    { item: 'Vaccines', quantity: Math.ceil(totalPeople * 0.1), requiresGenerator: true, requiresColdBox: true, transportVehicleType: 'van' },
    { item: 'Insulin', quantity: Math.ceil(totalPeople * 0.02), requiresGenerator: true, requiresColdBox: true, transportVehicleType: 'van' },
  ];

  // Vaccine/insulin needs (estimate)
  const vaccineInsulinNeeds = coldChainRequirements.reduce((sum, c) => sum + c.quantity, 0);

  // Daily schedule (5 days, 8am-6pm for doctors)
  const dailySchedule: MedicalDailySchedule[] = [];
  const camps = ['Govt Girls School', 'Community Hall', 'BHU grounds'];

  for (let day = 1; day <= 5; day++) {
    const date = `2026-11-${19 + day}`;
    const doctorShifts: DoctorShift[] = [];

    for (const doctor of doctors) {
      for (const camp of camps) {
        doctorShifts.push({
          doctorName: doctor.name,
          campId: camp,
          startTime: '08:00',
          endTime: doctor.availableUntil,
        });
      }
    }

    // Medicine deliveries - van with cold box
    const medicineDeliveries: VehicleTrip[] = camps.map(camp => ({
      vehicleId: 'vehicle-van-1',
      vehicleType: 'van',
      from: 'Medical Warehouse',
      to: camp,
      cargoType: 'medical',
      cargoWeightKg: 100,
      cost: 10000,
    }));

    dailySchedule.push({
      day,
      date,
      doctorShifts,
      medicineDeliveries,
    });
  }

  const constraints: string[] = [
    `Medicine pack: Rs ${medicinePackCostPerPerson} per person (Finance)`,
    `Total people: ${totalPeople}, Total medicine cost: Rs ${totalMedicineCost}`,
    'Dr Sana available until 6pm daily (Medical volunteer)',
    'Vaccines and insulin require cold box with generator for whole trip (Medical volunteer)',
    'Medical budget: Rs 300,000 medical use only (Finance)',
  ];

  if (totalMedicineCost > 300000) {
    constraints.push(`WARNING: Medicine cost (Rs ${totalMedicineCost}) exceeds medical budget (Rs 300,000)`);
  }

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