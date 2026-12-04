import type { FoodPlan, DeliverySchedule, ExtractedFact } from '../contracts';
import { dateForDay, getOperationWindow } from './dateUtils';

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

  const rationKgPerFamilyPerDay = getRationKgPerFamilyPerDay(rationFacts);
  const { startDate, days } = getOperationWindow(facts);
  const totalRationKg = familyCount * rationKgPerFamilyPerDay * days;
  const dailyRequirementKg = familyCount * rationKgPerFamilyPerDay;

  // Supplier price: use latest non-stale price
  let pricePerKg = 0;
  let supplierName = '';
  let supplierPriceDate = '';

  for (const fact of [...priceFacts, ...rationFacts]) {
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
  for (let day = 1; day <= days; day++) {
    const dayRationKg = dailyRequirementKg;

    deliverySchedule.push({
      day,
      date: dateForDay(startDate, day - 1),
      rationKg: dayRationKg,
      truckTrips: 0,
      pickupTrips: 0,
      vanTrips: 0,
    });
  }

  const constraints: string[] = [];
  if (rationKgPerFamilyPerDay > 0) constraints.push(`Family ration: ${rationKgPerFamilyPerDay} kg/day`);
  else constraints.push('Ration rate unavailable');
  if (pricePerKg > 0) constraints.push(`Supplier price: Rs ${pricePerKg}/kg from ${supplierName} (${supplierPriceDate})`);
  else constraints.push('Supplier price unavailable');
  constraints.push(`Total ration needed: ${totalRationKg} kg for ${familyCount} families over ${days} days`);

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

function getRationKgPerFamilyPerDay(rationFacts: ExtractedFact[]): number {
  for (const fact of rationFacts) {
    const data = fact.data as Record<string, any>;
    const value = Number(data.kgPerFamilyPerDay ?? data.rationKgPerFamilyPerDay);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return 0;
}

function getFoodBudget(facts: ExtractedFact[]): number {
  const budgetFacts = facts.filter(f => f.type === 'budget_info' && !f.isStale && !f.isConflicting);
  for (const fact of budgetFacts) {
    const data = fact.data as Record<string, any>;
    if (data.purpose === 'food' && (data.amount || data.totalAmount)) {
      return data.amount || data.totalAmount;
    }
    if (data.purpose === 'food_only' && (data.amount || data.totalAmount)) {
      return data.amount || data.totalAmount;
    }
  }
  return 0;
}
