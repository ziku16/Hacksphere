import type { ShelterPlan, Camp, ExtractedFact } from '@contracts/types';

/**
 * Shelter Planning Module
 * Deterministic calculations for camp capacities, women/children areas, bedding kits
 */
export function planShelter(facts: ExtractedFact[]): ShelterPlan {
  const campFacts = facts.filter(f => f.type === 'camp_info' && !f.isStale && !f.isConflicting);
  const familyFacts = facts.filter(f => f.type === 'family_count' && !f.isStale && !f.isConflicting);
  const budgetFacts = facts.filter(f => f.type === 'budget_info' && !f.isStale && !f.isConflicting);

  // Build camps from facts
  const camps: Camp[] = campFacts.map(fact => {
    const data = fact.data as Record<string, any>;
    const capacity = data.capacity || 0;
    const womenChildrenCapacity = Math.floor(capacity * 0.7); // 70% for women and children

    return {
      id: `camp-${fact.id}`,
      name: data.name || 'Unknown Camp',
      capacity,
      currentOccupancy: 0, // Will be calculated from family count
      womenChildrenCapacity,
      womenChildrenOccupancy: 0,
      accessibleBy: data.accessibleBy || ['truck', 'pickup', 'van'],
    };
  });

  // Determine family count (higher count wins per NGO rule)
  let familiesNeedingShelter = 0;
  for (const fact of familyFacts) {
    const data = fact.data as Record<string, any>;
    const count = data.count || data.families || 0;
    if (count > familiesNeedingShelter) {
      familiesNeedingShelter = count;
    }
  }

  // Calculate occupancy (5 people per family from brief)
  const peoplePerFamily = 5;
  const totalPeople = familiesNeedingShelter * peoplePerFamily;
  const womenChildrenPeople = Math.floor(totalPeople * 0.7);

  // Distribute people across camps
  let remainingPeople = totalPeople;
  let remainingWomenChildren = womenChildrenPeople;

  for (const camp of camps) {
    const allocated = Math.min(camp.capacity, remainingPeople);
    camp.currentOccupancy = allocated;
    remainingPeople -= allocated;

    const womenChildrenAllocated = Math.min(camp.womenChildrenCapacity, remainingWomenChildren);
    camp.womenChildrenOccupancy = womenChildrenAllocated;
    remainingWomenChildren -= womenChildrenAllocated;
  }

  // Bedding kits: 1 per family at Rs 2,500 (from Finance message)
  let beddingKitCost = 2500;
  for (const fact of budgetFacts) {
    const data = fact.data as Record<string, any>;
    if (data.beddingKitCost) {
      beddingKitCost = data.beddingKitCost;
    }
  }

  const beddingKitsNeeded = familiesNeedingShelter;
  const totalBeddingCost = beddingKitsNeeded * beddingKitCost;

  // Calculate totals
  const totalCapacity = camps.reduce((sum, c) => sum + c.capacity, 0);
  const totalOccupancy = camps.reduce((sum, c) => sum + c.currentOccupancy, 0);
  const totalWomenChildrenCapacity = camps.reduce((sum, c) => sum + c.womenChildrenCapacity, 0);
  const totalWomenChildrenOccupancy = camps.reduce((sum, c) => sum + c.womenChildrenOccupancy, 0);

  // Constraints
  const constraints: string[] = [
    'Each camp must have separate women and children section (70% capacity)',
    'Bedding kit: Rs 2,500 per family (Finance)',
    `Total families needing shelter: ${familiesNeedingShelter} (higher count used per NGO Director)`,
  ];

  if (totalOccupancy > totalCapacity) {
    constraints.push(`WARNING: Total occupancy (${totalOccupancy}) exceeds total capacity (${totalCapacity})`);
  }

  return {
    camps,
    totalCapacity,
    totalOccupancy,
    totalWomenChildrenCapacity,
    totalWomenChildrenOccupancy,
    familiesNeedingShelter,
    beddingKitsNeeded,
    beddingKitCost,
    totalBeddingCost,
    constraints,
  };
}