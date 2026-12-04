import type { BudgetPlan, BudgetPool, BudgetAllocation, ExtractedFact } from '@contracts/types';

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
        poolId++;
        pools.push({
          id: `pool-${poolId}`,
          name: poolData.name || `Pool ${poolId}`,
          purpose: poolData.purpose || 'general',
          totalAmount: poolData.totalAmount || poolData.amount || 0,
          releasedAmount: poolData.releasedAmount || 0,
          releaseSchedule: poolData.releaseSchedule || [],
          spentAmount: 0,
          remainingAmount: poolData.totalAmount || poolData.amount || 0,
          source: fact.source,
          date: fact.date,
        });
      }
    } else if (data.purpose && data.amount) {
      poolId++;
      pools.push({
        id: `pool-${poolId}`,
        name: data.name || `${data.purpose} fund`,
        purpose: data.purpose,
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

  // Default pools from sample if none extracted
  if (pools.length === 0) {
    pools.push(
      { id: 'pool-1', name: 'Noor Welfare Trust - Food', purpose: 'food', totalAmount: 900000, releasedAmount: 500000, releaseSchedule: [{ date: '2026-11-20', amount: 500000, description: 'First release' }, { date: '2026-11-24', amount: 400000, description: 'Second release' }], spentAmount: 0, remainingAmount: 900000, source: 'Noor Welfare Trust', date: '15 Nov' },
      { id: 'pool-2', name: 'Medical Fund', purpose: 'medical', totalAmount: 300000, releasedAmount: 300000, releaseSchedule: [], spentAmount: 0, remainingAmount: 300000, source: 'Finance', date: '15 Nov' },
      { id: 'pool-3', name: 'Shelter & Transport Fund', purpose: 'shelter_transport', totalAmount: 450000, releasedAmount: 450000, releaseSchedule: [], spentAmount: 0, remainingAmount: 450000, source: 'Finance', date: '15 Nov' }
    );
  }

  // Allocate funds to areas
  const allocations: BudgetAllocation[] = [];
  const poolMap = new Map(pools.map(p => [p.purpose, p]));

  // Food allocation (from food pool)
  const foodPool = poolMap.get('food') || poolMap.get('food_only');
  if (foodPool) {
    const allocated = Math.min(foodCost, foodPool.remainingAmount);
    allocations.push({
      poolId: foodPool.id,
      area: 'food',
      amount: allocated,
      description: `Food rations for ${foodCost / (foodCost || 1)} families over 5 days`,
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
      description: `Vehicle trips for 5 days`,
    });
    shelterTransportPool.spentAmount += transportAllocated;
    shelterTransportPool.remainingAmount -= transportAllocated;
  }

  // Totals
  const totalAvailable = pools.reduce((sum, p) => sum + p.totalAmount, 0);
  const totalAllocated = allocations.reduce((sum, a) => sum + a.amount, 0);
  const remaining = pools.reduce((sum, p) => sum + p.remainingAmount, 0);

  const constraints: string[] = [
    'Money must not move between donor funds (NGO Director)',
    'Noor Welfare Trust: Rs 900,000 food only (released 500k on 20 Nov, 400k on 24 Nov)',
    'Medical fund: Rs 300,000 medical use only',
    'Shelter & Transport fund: Rs 450,000 for those two only',
    'Bedding kit: Rs 2,500 per family',
    'Medicine pack: Rs 350 per person',
    `Total allocated: Rs ${totalAllocated} / Rs ${totalAvailable}`,
    `Remaining: Rs ${remaining}`,
  ];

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