import { describe, expect, it } from 'vitest';
import { planBudget } from '../planning/budgetPlanner';
import { planFood } from '../planning/foodPlanner';
import { planMedical } from '../planning/medicalPlanner';
import { planShelter } from '../planning/shelterPlanner';
import { planShifts } from '../planning/shiftsPlanner';
import { planTransport } from '../planning/transportPlanner';
import type { ExtractedFact } from '../contracts';

function fact(type: ExtractedFact['type'], data: Record<string, unknown>, rawText = ''): ExtractedFact {
  const id = `${type}-${Math.random().toString(36).slice(2)}`;
  return {
    id,
    messageId: `${id}-message`,
    type,
    source: 'Synthetic test source',
    date: '2027-01-01',
    confidence: 1,
    data,
    rawText,
    isStale: false,
    isConflicting: false,
  };
}

describe('deterministic planning areas', () => {
  const facts: ExtractedFact[] = [
    fact('camp_info', { name: 'North Camp', capacity: 100 }),
    fact('camp_info', { name: 'South Camp', capacity: 50 }),
    fact('family_count', { count: 10, peoplePerFamily: 4 }),
    fact('constraint', { rule: 'women_children_separate', percentage: 50 }),
    fact('operation_dates', { startDate: '2027-01-01', endDate: '2027-01-02', days: 2 }),
    fact('ration_info', { kgPerFamilyPerDay: 2, beddingKitCost: 50 }),
    fact('supplier_price', { pricePerKg: 5 }),
    fact('transport_info', {
      vehicles: [
        { type: 'truck', capacityKg: 100, costPerTrip: 10, count: 1 },
        { type: 'pickup', capacityKg: 50, costPerTrip: 5, count: 1 },
        { type: 'van', capacityKg: 30, costPerTrip: 7, count: 1, hasGenerator: true, hasColdBox: true },
      ],
    }),
    fact('road_status', { location: 'North road', affectedVehicleTypes: ['truck'] }, 'North Camp road closed for trucks'),
    fact('medical_info', {
      doctor: 'Dr Test',
      availableUntil: '17:00',
      items: ['vaccines'],
      quantity: 4,
      coldChainRequired: true,
      requiresGenerator: true,
      requiresColdBox: true,
      medicinePackCost: 3,
    }),
    fact('budget_info', {
      pools: [
        { name: 'Food', purpose: 'food', totalAmount: 1000, releasedAmount: 1000 },
        { name: 'Medical', purpose: 'medical', totalAmount: 500, releasedAmount: 500 },
        { name: 'Shelter transport', purpose: 'shelter_transport', totalAmount: 1000, releasedAmount: 1000 },
      ],
    }),
    fact('volunteer_info', {
      totalVolunteers: 10,
      maxHoursPerDay: 8,
      volunteersPerShift: 2,
      shiftsPerDay: 2,
      hoursPerShift: 4,
      operatingHours: { start: '08:00', end: '16:00' },
    }),
  ];

  it('calculates all six areas from supplied facts without sample defaults', () => {
    const shelter = planShelter(facts);
    const food = planFood(facts, shelter.familiesNeedingShelter);
    const medical = planMedical(facts, shelter.totalOccupancy);
    const transport = planTransport(facts, food, medical, shelter.camps.map(camp => camp.name));
    const budget = planBudget(facts, food.totalFoodCost, medical.totalMedicineCost, shelter.totalBeddingCost, transport.totalCost);
    const shifts = planShifts(facts, shelter.camps);

    expect(shelter.totalCapacity).toBe(150);
    expect(shelter.totalOccupancy).toBe(40);
    expect(shelter.totalBeddingCost).toBe(500);
    expect(food.totalRationKg).toBe(40);
    expect(food.totalFoodCost).toBe(200);
    expect(food.deliverySchedule).toHaveLength(2);
    expect(medical.totalMedicineCost).toBe(120);
    expect(medical.coldChainRequirements[0]).toMatchObject({ item: 'vaccines', quantity: 4 });
    expect(transport.vehicles).toHaveLength(3);
    expect(transport.dailyTrips[0].foodTrips[0]).toMatchObject({ vehicleType: 'pickup', to: 'South Camp' });
    expect(transport.constraints.some(item => item.includes('North road'))).toBe(true);
    expect(budget.pools).toHaveLength(3);
    expect(shifts.totalVolunteers).toBe(10);
    expect(shifts.shifts).toHaveLength(8);
  });

  it('returns empty, non-fabricated plans for missing operational facts', () => {
    const shelter = planShelter([]);
    const food = planFood([], 0);
    const medical = planMedical([], 0);
    const transport = planTransport([], food, medical);
    const budget = planBudget([], food.totalFoodCost, medical.totalMedicineCost, shelter.totalBeddingCost, transport.totalCost);
    const shifts = planShifts([], []);

    expect(shelter.camps).toHaveLength(0);
    expect(food.pricePerKg).toBe(0);
    expect(food.deliverySchedule).toHaveLength(0);
    expect(medical.doctors).toHaveLength(0);
    expect(transport.vehicles).toHaveLength(0);
    expect(budget.pools).toHaveLength(0);
    expect(shifts.shifts).toHaveLength(0);
  });
});
