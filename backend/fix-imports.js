const fs = require('fs');
const path = require('path');

const files = [
  { file: 'src/ai/provider.ts', import: "import type { AreaTag, ModelCallTrace } from '../contracts';" },
  { file: 'src/ai/mockProvider.ts', import: "import type { AreaTag, ModelCallTrace } from '../contracts';" },
  { file: 'src/db/database.ts', import: "import type { RawMessage, ExtractedFact, ModelCallTrace, TraceSummary, OperationalPlan, RejectedMessage, AreaTag } from '../contracts';" },
  { file: 'src/services/messageParser.ts', import: "import type { RawMessage } from '../contracts';" },
  { file: 'src/services/factExtractor.ts', import: "import type { RawMessage, ExtractedFact, AreaTag } from '../contracts';" },
  { file: 'src/services/conflictResolver.ts', import: "import type { ExtractedFact } from '../contracts';" },
  { file: 'src/services/orchestrator.ts', import: "import type { RawMessage, ExtractedFact, OperationalPlan, AreaTag, ModelCallTrace, TraceSummary, RejectedMessage } from '../contracts';" },
  { file: 'src/planning/shelterPlanner.ts', import: "import type { ShelterPlan, Camp, ExtractedFact } from '../contracts';" },
  { file: 'src/planning/foodPlanner.ts', import: "import type { FoodPlan, DeliverySchedule, ExtractedFact } from '../contracts';" },
  { file: 'src/planning/transportPlanner.ts', import: "import type { TransportPlan, Vehicle, RoadClosure, DailyTripPlan, VehicleTrip, ExtractedFact } from '../contracts';" },
  { file: 'src/planning/medicalPlanner.ts', import: "import type { MedicalPlan, DoctorAvailability, ColdChainRequirement, MedicalDailySchedule, DoctorShift, VehicleTrip, ExtractedFact } from '../contracts';" },
  { file: 'src/planning/budgetPlanner.ts', import: "import type { BudgetPlan, BudgetPool, BudgetAllocation, ExtractedFact } from '../contracts';" },
  { file: 'src/planning/shiftsPlanner.ts', import: "import type { VolunteerShiftPlan, CampShiftRequirement, ShiftSchedule, DoctorShiftCoverage, ExtractedFact } from '../contracts';" },
  { file: 'src/routes/operations.ts', import: "import { RunOperationsRequest, ProcessMessageRequest, RunOperationsResponse, ProcessMessageResponse, CurrentPlanResponse, TraceResponse, RejectionsResponse, HealthResponse, ExportResponse, ErrorResponse, OperationalPlan, TraceSummary, RejectedMessage, AreaTag } from '../contracts';" },
];

for (const { file, import: importLine } of files) {
  const fullPath = path.join(__dirname, file);
  let content = fs.readFileSync(fullPath, 'utf-8');
  
  // Find the first import line and replace it
  const lines = content.split('\n');
  let importFound = false;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith('import ') && !importFound) {
      // Check if this is the contracts import
      if (lines[i].includes('contracts') || lines[i].includes('@/') || lines[i].includes('../../contracts') || lines[i].includes('@contracts')) {
        lines[i] = importLine;
        importFound = true;
        break;
      }
    }
  }
  
  // If no contracts import found, add it at the top after any existing imports
  if (!importFound) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim().startsWith('import ')) {
        lines.splice(i + 1, 0, importLine);
        break;
      }
    }
  }
  
  fs.writeFileSync(fullPath, lines.join('\n'));
  console.log(`Fixed ${file}`);
}

console.log('Done!');
