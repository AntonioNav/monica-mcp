import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import express from 'express';
import cors from 'cors';
import { appConfig } from './config.js';
import { logger } from './logger.js';
import { MonicaClient } from './client/MonicaClient.js';
import { registerTools } from './tools/registerTools.js';
import { registerResources } from './resources/registerResources.js';

async function main() {

  const server = new McpServer({
    name: 'monica-crm-mcp',
    version: '0.1.0'
  });

  const monicaClient = new MonicaClient({
    baseUrl: appConfig.baseUrl,
    token: appConfig.token,
    tokenType: appConfig.tokenType,
    userToken: appConfig.userToken,
    logger
  });

  registerTools({ server, client: monicaClient, logger });
  registerResources({ server, client: monicaClient, logger });

  if (appConfig.transportType === 'sse') {
    const app = express();
    app.use(cors());

    let transport: SSEServerTransport | undefined;

    app.get(appConfig.sseEndpoint, async (req, res) => {
      transport = new SSEServerTransport('/messages', res);
      await server.connect(transport);
      logger.info(`New SSE connection established at ${appConfig.sseEndpoint}`);
    });

    app.post('/messages', async (req, res) => {
      if (!transport) {
        res.status(400).send('No active SSE connection');
        return;
      }
      await transport.handlePostMessage(req, res);
    });

    app.listen(appConfig.port, () => {
      logger.info(`Monica CRM MCP server (SSE) running on port ${appConfig.port}`);
      logger.info(`SSE endpoint: ${appConfig.sseEndpoint}`);
      logger.info(`Message endpoint: /messages`);
    });
  } else {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    logger.info('Monica CRM MCP server (Stdio) connected. Awaiting requests...');
  }

  const shutdown = async () => {
    logger.info('Shutting down Monica MCP server...');
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  logger.error({ err: error }, 'Failed to start Monica MCP server');
  process.exit(1);
});
