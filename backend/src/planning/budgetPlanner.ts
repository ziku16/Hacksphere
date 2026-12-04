import type { BudgetPlan, BudgetPool, BudgetAllocation, ExtractedFact } from '../contracts';

/**
 * Budget Planning Module
 * Deterministic calculations for budget pools, allocations, restricted funds
 */
export function planBudget(facts: ExtractedFact[], foodCost: number, medicalCost: number, shelterCost: number, transportCost: number): BudgetPlan {
  const budgetFacts = facts.filter(f => f.type === 'budget_info' && !f.isStale && !f.isConflicting);

  // Build budget pools from facts
  const pools: BudgetPool[] = [];
  let poolId = 0;

  for (const fact of budgetFacts) {
    const data = fact.data as Record<string, any>;

    // Handle different budget formats
    if (data.pools && Array.isArray(data.pools)) {
      for (const poolData of data.pools) {
        if (!isBudgetPurpose(poolData.purpose)) continue;
        poolId++;
        pools.push({
          id: `pool-${poolId}`,
          name: poolData.name || `Pool ${poolId}`,
          purpose: poolData.purpose,
          totalAmount: poolData.totalAmount || poolData.amount || 0,
          releasedAmount: poolData.releasedAmount || 0,
          releaseSchedule: poolData.releaseSchedule || [],
          spentAmount: 0,
          remainingAmount: poolData.totalAmount || poolData.amount || 0,
          source: fact.source,
          date: fact.date,
        });
      }
    } else if (data.purpose && (data.amount || data.totalAmount)) {
      poolId++;
      pools.push({
        id: `pool-${poolId}`,
        name: data.name || `${data.purpose} fund`,
        purpose: data.purpose as 'food' | 'medical' | 'shelter_transport',
        totalAmount: data.totalAmount || data.amount,
        releasedAmount: data.releasedAmount || data.amount,
        releaseSchedule: data.releaseSchedule || [],
        spentAmount: 0,
        remainingAmount: data.totalAmount || data.amount,
        source: fact.source,
        date: fact.date,
      });
    }
  }

  // Allocate funds to areas
  const allocations: BudgetAllocation[] = [];
  const poolMap = new Map(pools.map(p => [p.purpose, p]));

  // Food allocation (from food pool)
  const foodPool = poolMap.get('food');
  if (foodPool) {
    const allocated = Math.min(foodCost, foodPool.remainingAmount);
    allocations.push({
      poolId: foodPool.id,
      area: 'food',
      amount: allocated,
      description: 'Food rations',
    });
    foodPool.spentAmount += allocated;
    foodPool.remainingAmount -= allocated;
  }

  // Medical allocation (from medical pool)
  const medicalPool = poolMap.get('medical');
  if (medicalPool) {
    const allocated = Math.min(medicalCost, medicalPool.remainingAmount);
    allocations.push({
      poolId: medicalPool.id,
      area: 'medical',
      amount: allocated,
      description: `Medicine packs for affected people`,
    });
    medicalPool.spentAmount += allocated;
    medicalPool.remainingAmount -= allocated;
  }

  // Shelter allocation (from shelter_transport pool)
  const shelterTransportPool = poolMap.get('shelter_transport');
  if (shelterTransportPool) {
    const shelterAllocated = Math.min(shelterCost, shelterTransportPool.remainingAmount);
    allocations.push({
      poolId: shelterTransportPool.id,
      area: 'shelter',
      amount: shelterAllocated,
      description: `Bedding kits for families`,
    });
    shelterTransportPool.spentAmount += shelterAllocated;
    shelterTransportPool.remainingAmount -= shelterAllocated;

    const remainingForTransport = shelterTransportPool.remainingAmount;
    const transportAllocated = Math.min(transportCost, remainingForTransport);
    allocations.push({
      poolId: shelterTransportPool.id,
      area: 'transport',
      amount: transportAllocated,
      description: 'Vehicle trips',
    });
    shelterTransportPool.spentAmount += transportAllocated;
    shelterTransportPool.remainingAmount -= transportAllocated;
  }

  // Totals
  const totalAvailable = pools.reduce((sum, p) => sum + p.totalAmount, 0);
  const totalAllocated = allocations.reduce((sum, a) => sum + a.amount, 0);
  const remaining = pools.reduce((sum, p) => sum + p.remainingAmount, 0);

  const constraints: string[] = [
    `Total allocated: Rs ${totalAllocated} / Rs ${totalAvailable}`,
    `Remaining: Rs ${remaining}`,
  ];

  if (pools.length === 0) constraints.push('No restricted budget pools available');
  if (foodCost > 0 && !foodPool) constraints.push('Food cost has no matching restricted pool');
  if (medicalCost > 0 && !medicalPool) constraints.push('Medical cost has no matching restricted pool');
  if ((shelterCost > 0 || transportCost > 0) && !shelterTransportPool) {
    constraints.push('Shelter and transport costs have no matching restricted pool');
  }

  if (foodPool && foodCost > foodPool.totalAmount) constraints.push(`WARNING: Food cost exceeds ${foodPool.name}`);
  if (medicalPool && medicalCost > medicalPool.totalAmount) constraints.push(`WARNING: Medical cost exceeds ${medicalPool.name}`);
  if (shelterTransportPool && shelterCost + transportCost > shelterTransportPool.totalAmount) {
    constraints.push(`WARNING: Shelter and transport costs exceed ${shelterTransportPool.name}`);
  }

  // Check for violations
  for (const pool of pools) {
    if (pool.spentAmount > pool.totalAmount) {
      constraints.push(`VIOLATION: ${pool.name} overspent by Rs ${pool.spentAmount - pool.totalAmount}`);
    }
  }

  return {
    pools,
    allocations,
    totalAvailable,
    totalAllocated,
    remaining,
    constraints,
  };
}

function isBudgetPurpose(value: unknown): value is BudgetPool['purpose'] {
  return value === 'food' || value === 'medical' || value === 'shelter_transport';
}
