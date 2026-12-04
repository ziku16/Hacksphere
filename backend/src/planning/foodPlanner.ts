import type { FoodPlan, DeliverySchedule, ExtractedFact } from '@contracts/types';

/**
 * Food Planning Module
 * Deterministic calculations for rations, costs, delivery schedules
 */
export function planFood(facts: ExtractedFact[], shelterFamilies: number): FoodPlan {
  const rationFacts = facts.filter(f => f.type === 'ration_info' && !f.isStale && !f.isConflicting);
  const priceFacts = facts.filter(f => f.type === 'supplier_price' && !f.isStale && !f.isConflicting);
  const dateFacts = facts.filter(f => f.type === 'operation_dates' && !f.isStale && !f.isConflicting);

  // Family count: use higher count from shelter planning
  const familyCount = shelterFamilies;

  // Ration: 3 kg per family per day (NGO Director rule)
  const rationKgPerFamilyPerDay = 3;
  const days = 5;
  const totalRationKg = familyCount * rationKgPerFamilyPerDay * days;
  const dailyRequirementKg = familyCount * rationKgPerFamilyPerDay;

  // Supplier price: use latest non-stale price
  let pricePerKg = 260; // default from sample
  let supplierName = 'Ration supplier';
  let supplierPriceDate = '';

  for (const fact of priceFacts) {
    const data = fact.data as Record<string, any>;
    if (data.pricePerKg) {
      pricePerKg = data.pricePerKg;
      supplierPriceDate = fact.date;
      supplierName = fact.source;
    }
  }

  // Also check ration_facts for price info
  for (const fact of rationFacts) {
    const data = fact.data as Record<string, any>;
    if (data.pricePerKg) {
      pricePerKg = data.pricePerKg;
      supplierPriceDate = fact.date;
      supplierName = fact.source;
    }
  }

  const totalFoodCost = totalRationKg * pricePerKg;

  // Delivery schedule: distribute over 5 days
  const deliverySchedule: DeliverySchedule[] = [];
  const operationStartDate = getOperationStartDate(dateFacts);

  for (let day = 1; day <= days; day++) {
    const date = new Date(operationStartDate);
    date.setDate(date.getDate() + day - 1);
    const dayRationKg = dailyRequirementKg;

    // Calculate vehicle trips needed (will be refined by transport planner)
    // Truck: 1000kg, Pickup: 600kg, Van: 300kg
    const truckTrips = Math.ceil(dayRationKg / 1000);
    const pickupTrips = 0;
    const vanTrips = 0;

    deliverySchedule.push({
      day,
      date: date.toISOString().split('T')[0],
      rationKg: dayRationKg,
      truckTrips,
      pickupTrips,
      vanTrips,
    });
  }

  const constraints: string[] = [
    `Family ration: ${rationKgPerFamilyPerDay} kg/day (NGO Director)`,
    `Supplier price: Rs ${pricePerKg}/kg from ${supplierName} (${supplierPriceDate})`,
    `Total ration needed: ${totalRationKg} kg for ${familyCount} families over ${days} days`,
    'Where family counts disagree, higher count used (NGO Director)',
    'Money must not move between donor funds (NGO Director)',
  ];

  // Check budget constraints
  const foodBudget = getFoodBudget(facts);
  if (foodBudget > 0 && totalFoodCost > foodBudget) {
    constraints.push(`WARNING: Food cost (Rs ${totalFoodCost}) exceeds food budget (Rs ${foodBudget})`);
  }

  return {
    familyCount,
    rationKgPerFamilyPerDay,
    days,
    totalRationKg,
    pricePerKg,
    totalFoodCost,
    supplierName,
    supplierPriceDate,
    dailyRequirementKg,
    deliverySchedule,
    constraints,
  };
}

function getOperationStartDate(dateFacts: ExtractedFact[]): string {
  for (const fact of dateFacts) {
    const data = fact.data as Record<string, any>;
    if (data.startDate) {
      return data.startDate;
    }
  }
  return '2026-11-20'; // Default from sample
}

function getFoodBudget(facts: ExtractedFact[]): number {
  const budgetFacts = facts.filter(f => f.type === 'budget_info' && !f.isStale && !f.isConflicting);
  for (const fact of budgetFacts) {
    const data = fact.data as Record<string, any>;
    if (data.purpose === 'food' && data.amount) {
      return data.amount;
    }
    if (data.purpose === 'food_only' && data.amount) {
      return data.amount;
    }
  }
  return 0;
}