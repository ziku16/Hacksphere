import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { randomUUID } from 'crypto';
import { unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  RunOperationsResponse,
  ProcessMessageResponse,
  CurrentPlanResponse,
  TraceResponse,
  RejectionsResponse,
  HealthResponse,
  ExportResponse,
  ErrorResponse,
  OperationalPlan,
  TraceSummary,
  RejectedMessage,
  AreaTag,
} from '../contracts';
import { createNewOperation, ReliefOpsOrchestrator } from '../services/orchestrator.js';
import { getLatestPlan, getLatestOperation, buildTraceSummary, getRejectedMessages } from '../db/database.js';
import { ProcessMessageRequestSchema } from '../contracts/schemas.js';

export async function operationsRoutes(app: FastifyInstance) {
  // POST /api/operations/run - Initial planning from a browser-uploaded TXT file
  app.post('/api/operations/run', async (request: FastifyRequest, reply: FastifyReply) => {
    let temporaryFilePath: string | undefined;
    try {
      const requestContentType = request.headers['content-type']?.toLowerCase() || '';
      if (!requestContentType.startsWith('multipart/form-data')) {
        return reply.status(400).send({
          success: false,
          error: 'The run endpoint accepts a multipart/form-data upload with a file field.',
          message: 'TXT file upload required',
        } satisfies ErrorResponse);
      }

      const upload = await request.file();
      if (!upload || upload.fieldname !== 'file') {
        return reply.status(400).send({
          success: false,
          error: 'Expected a multipart field named file.',
          message: 'TXT file is required',
        } satisfies ErrorResponse);
      }

      const filename = upload.filename || '';
      const fileContentType = upload.mimetype.toLowerCase();
      if (!/\.txt$/i.test(filename)) {
        upload.file.resume();
        return reply.status(415).send({
          success: false,
          error: 'Only .txt files are accepted.',
          message: 'Unsupported file type',
        } satisfies ErrorResponse);
      }
      if (fileContentType && !['text/plain', 'application/octet-stream'].includes(fileContentType)) {
        upload.file.resume();
        return reply.status(415).send({
          success: false,
          error: 'The uploaded file must have a text/plain content type.',
          message: 'Unsupported file type',
        } satisfies ErrorResponse);
      }

      const content = await upload.toBuffer();
      if (upload.file.truncated) {
        return reply.status(413).send({
          success: false,
          error: 'The uploaded file exceeds the 5 MiB limit.',
          message: 'File too large',
        } satisfies ErrorResponse);
      }
      if (content.length === 0) {
        return reply.status(400).send({
          success: false,
          error: 'The uploaded TXT file is empty.',
          message: 'Empty file',
        } satisfies ErrorResponse);
      }

      temporaryFilePath = join(tmpdir(), `reliefops-upload-${randomUUID()}.txt`);
      await writeFile(temporaryFilePath, content, { flag: 'wx', mode: 0o600 });

      const operationId = await createNewOperation(filename);
      const orchestrator = new ReliefOpsOrchestrator(operationId);
      const { plan, trace } = await orchestrator.runInitialPlan(temporaryFilePath);

      const response: RunOperationsResponse = {
        success: true,
        planId: plan.id,
        plan,
        trace,
        message: `Initial plan created from ${filename}`,
      };

      return reply.send(response);
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'FST_REQ_FILE_TOO_LARGE') {
        return reply.status(413).send({
          success: false,
          error: 'The uploaded file exceeds the 5 MiB limit.',
          message: 'File too large',
        } satisfies ErrorResponse);
      }
      const errorResponse: ErrorResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: 'Failed to run initial planning',
      };
      return reply.status(500).send(errorResponse);
    } finally {
      if (temporaryFilePath) await unlink(temporaryFilePath).catch(() => undefined);
    }
  });

  // POST /api/operations/messages - Process new message
  app.post('/api/operations/messages', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const parsedRequest = ProcessMessageRequestSchema.safeParse(request.body);
      if (!parsedRequest.success) {
        return reply.status(400).send({
          success: false,
          error: JSON.stringify(parsedRequest.error.flatten()),
          message: 'Invalid message request',
        } satisfies ErrorResponse);
      }
      const { message } = parsedRequest.data;
      const operation = await getLatestOperation();
      if (!operation) {
        const errorResponse: ErrorResponse = {
          success: false,
          error: 'No active operation found. Run initial planning first.',
          message: 'No active operation',
        };
        return reply.status(400).send(errorResponse);
      }

      const orchestrator = new ReliefOpsOrchestrator(operation.id);
      const { plan, trace, updatedAreas, modelCallsUsed } = await orchestrator.processNewMessage(message);

      const response: ProcessMessageResponse = {
        success: true,
        planId: plan.id,
        plan,
        trace,
        updatedAreas,
        modelCallsUsed,
        message: `Processed message from ${message.source}, updated areas: ${updatedAreas.join(', ')}`,
      };

      return reply.send(response);
    } catch (error) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: 'Failed to process message',
      };
      return reply.status(500).send(errorResponse);
    }
  });

  // GET /api/operations/current - Get latest operational plan
  app.get('/api/operations/current', async (_request: FastifyRequest, reply: FastifyReply) => {
    try {
      const operation = await getLatestOperation();
      if (!operation) {
        const response: CurrentPlanResponse = {
          success: true,
          plan: null,
          message: 'No active operation found',
        };
        return reply.send(response);
      }

      const plan = await getLatestPlan(operation.id);
      const response: CurrentPlanResponse = {
        success: true,
        plan: plan || null,
        message: plan ? 'Current operational plan retrieved' : 'No plan generated yet',
      };

      return reply.send(response);
    } catch (error) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: 'Failed to get current plan',
      };
      return reply.status(500).send(errorResponse);
    }
  });

  // GET /api/operations/trace - Get full model execution trace
  app.get('/api/operations/trace', async (_request: FastifyRequest, reply: FastifyReply) => {
    try {
      const operation = await getLatestOperation();
      if (!operation) {
        const emptyTrace: TraceSummary = {
          calls: [],
          totalInputTokens: 0,
          totalOutputTokens: 0,
          totalTokens: 0,
          byArea: {
            reading: { calls: 0, tokens: 0 },
            shelter: { calls: 0, tokens: 0 },
            food: { calls: 0, tokens: 0 },
            transport: { calls: 0, tokens: 0 },
            medical: { calls: 0, tokens: 0 },
            budget: { calls: 0, tokens: 0 },
            shifts: { calls: 0, tokens: 0 },
          },
        };
        const response: TraceResponse = {
          success: true,
          trace: emptyTrace,
          message: 'No active operation found',
        };
        return reply.send(response);
      }

      const trace = await buildTraceSummary(operation.id);

      const response: TraceResponse = {
        success: true,
        trace,
        message: `Trace retrieved: ${trace.calls.length} model calls, ${trace.totalTokens} total tokens`,
      };

      return reply.send(response);
    } catch (error) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: 'Failed to get trace',
      };
      return reply.status(500).send(errorResponse);
    }
  });

  // GET /api/operations/rejections - Get rejected messages
  app.get('/api/operations/rejections', async (_request: FastifyRequest, reply: FastifyReply) => {
    try {
      const operation = await getLatestOperation();
      if (!operation) {
        const response: RejectionsResponse = {
          success: true,
          rejections: [],
          message: 'No active operation found',
        };
        return reply.send(response);
      }

      const rejections = await getRejectedMessages(operation.id);

      const response: RejectionsResponse = {
        success: true,
        rejections,
        message: `${rejections.length} rejected/stale/conflicting messages`,
      };

      return reply.send(response);
    } catch (error) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: 'Failed to get rejections',
      };
      return reply.status(500).send(errorResponse);
    }
  });

  // GET /api/operations/health - Backend health
  app.get('/api/operations/health', async (_request: FastifyRequest, reply: FastifyReply) => {
    const response: HealthResponse = {
      success: true,
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      uptime: process.uptime(),
    };
    return reply.send(response);
  });

  // GET /api/operations/export - Export final plan and trace
  app.get('/api/operations/export', async (_request: FastifyRequest, reply: FastifyReply) => {
    try {
      const operation = await getLatestOperation();
      if (!operation) {
        const errorResponse: ErrorResponse = {
          success: false,
          error: 'No active operation found',
          message: 'No active operation',
        };
        return reply.status(400).send(errorResponse);
      }

      const plan = await getLatestPlan(operation.id);
      if (!plan) {
        const errorResponse: ErrorResponse = {
          success: false,
          error: 'No plan generated yet',
          message: 'No plan to export',
        };
        return reply.status(400).send(errorResponse);
      }
      const trace = await buildTraceSummary(operation.id);
      const rejections = await getRejectedMessages(operation.id);

      const filename = `reliefops-export-${operation.id}-${Date.now()}.json`;

      const response: ExportResponse = {
        success: true,
        data: { plan, trace, rejections },
        filename,
        message: 'Export generated successfully',
      };

      return reply.send(response);
    } catch (error) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: 'Failed to export',
      };
      return reply.status(500).send(errorResponse);
    }
  });
}
