import type { ShelterPlan, Camp, ExtractedFact } from '../contracts';

/**
 * Shelter Planning Module
 * Deterministic calculations for camp capacities, women/children areas, bedding kits
 */
export function planShelter(facts: ExtractedFact[]): ShelterPlan {
  const campFacts = facts.filter(f => f.type === 'camp_info' && !f.isStale && !f.isConflicting);
  const familyFacts = facts.filter(f => f.type === 'family_count' && !f.isStale && !f.isConflicting);
  const costFacts = facts.filter(f => ['budget_info', 'ration_info'].includes(f.type) && !f.isStale && !f.isConflicting);

  // Build camps from facts
  const camps: Camp[] = campFacts.map(fact => {
    const data = fact.data as Record<string, any>;
    const capacity = data.capacity || 0;
    const womenChildrenCapacity = Math.floor(capacity * getWomenChildrenShare(facts));

    return {
      id: `camp-${fact.id}`,
      name: data.name || 'Unknown Camp',
      capacity,
      currentOccupancy: 0, // Will be calculated from family count
      womenChildrenCapacity,
      womenChildrenOccupancy: 0,
      accessibleBy: Array.isArray(data.accessibleBy) ? data.accessibleBy : [],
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
  const peoplePerFamily = getPeoplePerFamily(familyFacts);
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
  let beddingKitCost = 0;
  for (const fact of costFacts) {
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
  const constraints: string[] = [`Total families needing shelter: ${familiesNeedingShelter}`];
  if (beddingKitCost > 0) constraints.push(`Bedding kit: Rs ${beddingKitCost} per family`);
  else constraints.push('Bedding kit cost unavailable');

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

function getPeoplePerFamily(familyFacts: ExtractedFact[]): number {
  for (const fact of familyFacts) {
    const value = Number((fact.data as Record<string, any>).peoplePerFamily);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return 0;
}

function getWomenChildrenShare(facts: ExtractedFact[]): number {
  const constraint = facts.find(f => f.type === 'constraint' && !f.isStale && !f.isConflicting && (f.data as Record<string, any>).rule === 'women_children_separate');
  const percentage = Number((constraint?.data as Record<string, any> | undefined)?.percentage);
  return Number.isFinite(percentage) && percentage >= 0 && percentage <= 100 ? percentage / 100 : 0;
}
