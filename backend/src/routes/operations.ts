import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { v4 as uuidv4 } from 'crypto';
import {
  RunOperationsRequestSchema,
  ProcessMessageRequestSchema,
  RunOperationsResponse,
  ProcessMessageResponse,
  CurrentPlanResponse,
  TraceResponse,
  RejectionsResponse,
  HealthResponse,
  ExportResponse,
  ErrorResponse,
} from '@contracts/types';
import { getOrCreateOperation } from '../services/orchestrator';
import { getLatestPlan, getLatestOperation } from '../db/database';

export async function operationsRoutes(app: FastifyInstance) {
  // POST /api/operations/run - Initial planning from text file
  app.post<{ Body: z.infer<typeof RunOperationsRequestSchema> }>(
    '/api/operations/run',
    {
      schema: {
        body: RunOperationsRequestSchema,
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              planId: { type: 'string' },
              plan: { type: 'object' },
              trace: { type: 'object' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: z.infer<typeof RunOperationsRequestSchema> }>, reply: FastifyReply) => {
      try {
        const { messageFilePath } = request.body;
        const operationId = await getOrCreateOperation(messageFilePath);

        const { ReliefOpsOrchestrator } = await import('../services/orchestrator');
        const orchestrator = new ReliefOpsOrchestrator(operationId);
        const { plan, trace } = await orchestrator.runInitialPlan(messageFilePath);

        const response: RunOperationsResponse = {
          success: true,
          planId: plan.id,
          plan,
          trace,
          message: `Initial plan created from ${messageFilePath}`,
        };

        return reply.send(response);
      } catch (error) {
        const errorResponse: ErrorResponse = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
          message: 'Failed to run initial planning',
        };
        return reply.status(500).send(errorResponse);
      }
    }
  );

  // POST /api/operations/messages - Process new message
  app.post<{ Body: z.infer<typeof ProcessMessageRequestSchema> }>(
    '/api/operations/messages',
    {
      schema: {
        body: ProcessMessageRequestSchema,
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              planId: { type: 'string' },
              plan: { type: 'object' },
              trace: { type: 'object' },
              updatedAreas: { type: 'array', items: { type: 'string' } },
              modelCallsUsed: { type: 'integer' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: z.infer<typeof ProcessMessageRequestSchema> }>, reply: FastifyReply) => {
      try {
        const { message } = request.body;
        const operation = getLatestOperation();
        if (!operation) {
          const errorResponse: ErrorResponse = {
            success: false,
            error: 'No active operation found. Run initial planning first.',
            message: 'No active operation',
          };
          return reply.status(400).send(errorResponse);
        }

        const { ReliefOpsOrchestrator } = await import('../services/orchestrator');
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
    }
  );

  // GET /api/operations/current - Get latest operational plan
  app.get('/api/operations/current', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            plan: { type: 'object' },
            message: { type: 'string' },
          },
        },
      },
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      try {
        const operation = getLatestOperation();
        if (!operation) {
          const response: CurrentPlanResponse = {
            success: true,
            plan: null,
            message: 'No active operation found',
          };
          return reply.send(response);
        }

        const plan = getLatestPlan(operation.id);
        const response: CurrentPlanResponse = {
          success: true,
          plan,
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
    }
  );

  // GET /api/operations/trace - Get full model execution trace
  app.get('/api/operations/trace', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            trace: { type: 'object' },
            message: { type: 'string' },
          },
        },
      },
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      try {
        const operation = getLatestOperation();
        if (!operation) {
          const response: TraceResponse = {
            success: true,
            trace: { calls: [], totalInputTokens: 0, totalOutputTokens: 0, totalTokens: 0, byArea: {} },
            message: 'No active operation found',
          };
          return reply.send(response);
        }

        const { buildTraceSummary } = await import('../db/database');
        const trace = buildTraceSummary(operation.id);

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
    }
  );

  // GET /api/operations/rejections - Get rejected messages
  app.get('/api/operations/rejections', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            rejections: { type: 'array', items: { type: 'object' } },
            message: { type: 'string' },
          },
        },
      },
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      try {
        const operation = getLatestOperation();
        if (!operation) {
          const response: RejectionsResponse = {
            success: true,
            rejections: [],
            message: 'No active operation found',
          };
          return reply.send(response);
        }

        const { getRejectedMessages } = await import('../db/database');
        const rejections = getRejectedMessages(operation.id);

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
    }
  );

  // GET /api/operations/health - Backend health
  app.get('/api/operations/health', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            status: { type: 'string', enum: ['healthy', 'degraded', 'unhealthy'] },
            timestamp: { type: 'string' },
            version: { type: 'string' },
            uptime: { type: 'number' },
          },
        },
      },
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const response: HealthResponse = {
        success: true,
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        uptime: process.uptime(),
      };
      return reply.send(response);
    }
  );

  // GET /api/operations/export - Export final plan and trace
  app.get('/api/operations/export', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                plan: { type: 'object' },
                trace: { type: 'object' },
                rejections: { type: 'array', items: { type: 'object' } },
              },
            },
            filename: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      try {
        const operation = getLatestOperation();
        if (!operation) {
          const errorResponse: ErrorResponse = {
            success: false,
            error: 'No active operation found',
            message: 'No active operation',
          };
          return reply.status(400).send(errorResponse);
        }

        const plan = getLatestPlan(operation.id);
        const { buildTraceSummary, getRejectedMessages } = await import('../db/database');
        const trace = buildTraceSummary(operation.id);
        const rejections = getRejectedMessages(operation.id);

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
    }
  );
}