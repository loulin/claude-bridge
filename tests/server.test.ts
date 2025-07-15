import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import request from 'supertest';
import { BridgeServer } from '../src/server';
import { Config, OpenAIResponse } from '../src/types';
import { ApiConverter } from '../src/converter';

// Mock the entire converter module
jest.mock('../src/converter');

const MockApiConverter = ApiConverter as jest.Mocked<typeof ApiConverter>;

describe('BridgeServer', () => {
  let server: BridgeServer;
  const mockConfig: Config = {
    url: 'https://api.example.com/v1',
    model: 'test-model',
    apiKey: 'test-key',
    port: 8000,
    host: 'localhost',
    maxTokens: 8000,
    timeout: 30,
    logLevel: 'error', // Suppress logs during tests
  };

  beforeEach(() => {
    // Clear all previous mock implementations and calls
    jest.clearAllMocks();
    server = new BridgeServer(mockConfig);
  });

  describe('Health Checks', () => {
    it('GET /health should return healthy status', async () => {
      const response = await request(server['app']).get('/health').expect(200);
      expect(response.body.status).toBe('healthy');
    });
  });

  describe('POST /v1/messages', () => {
    it('should process a valid request and return a 200 response', async () => {
      const mockClaudeRequest = {
        model: 'claude-model',
        messages: [{ role: 'user', content: 'Hello' }],
        max_tokens: 100,
      };

      const mockOpenAIRequest = { model: 'test-model', messages: [], max_tokens: 100 };
      const mockOpenAIResponse: OpenAIResponse = {
        id: '1',
        object: 'chat.completion' as const,
        created: Math.floor(Date.now() / 1000),
        model: 'test-model',
        choices: [{ index: 0, message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
      };
      const mockClaudeResponse = { id: '1', content: [{ type: 'text', text: 'Hi' }], stop_reason: 'end_turn' };

      // Setup mock implementations for this specific test
      MockApiConverter.prototype.claudeToOpenAI.mockReturnValue(mockOpenAIRequest);
      MockApiConverter.prototype.makeRequest.mockResolvedValue(mockOpenAIResponse);
      MockApiConverter.prototype.openAIToClaude.mockReturnValue(mockClaudeResponse as any);

      const response = await request(server['app'])
        .post('/v1/messages')
        .send(mockClaudeRequest)
        .expect(200);

      expect(response.body).toEqual(mockClaudeResponse);
      expect(MockApiConverter.prototype.claudeToOpenAI).toHaveBeenCalledWith(mockClaudeRequest);
      expect(MockApiConverter.prototype.makeRequest).toHaveBeenCalledWith(mockOpenAIRequest);
      expect(MockApiConverter.prototype.openAIToClaude).toHaveBeenCalledWith(mockOpenAIResponse, mockClaudeRequest.model);
    });

    it('should return 400 for invalid requests (e.g., missing messages)', async () => {
      const invalidRequest = { model: 'claude-model', max_tokens: 100 }; // Missing 'messages'

      const response = await request(server['app'])
        .post('/v1/messages')
        .send(invalidRequest)
        .expect(400);

      expect(response.body.error.type).toBe('invalid_request');
      expect(response.body.error.message).toContain('messages array is required');
    });

    it('should return 500 if the conversion process fails', async () => {
      const mockClaudeRequest = {
        model: 'claude-model',
        messages: [{ role: 'user', content: 'Hello' }],
        max_tokens: 100,
      };

      // Simulate a failure in the conversion step
      const conversionError = new Error('Something went wrong during conversion');
      MockApiConverter.prototype.claudeToOpenAI.mockImplementation(() => {
        throw conversionError;
      });

      const response = await request(server['app'])
        .post('/v1/messages')
        .send(mockClaudeRequest)
        .expect(500);

      expect(response.body.error.type).toBe('internal_error');
      expect(response.body.error.message).toBe('An internal error occurred');
    });
  });

  describe('404 Not Found', () => {
    it('should return a 404 for unknown routes', async () => {
      const response = await request(server['app']).get('/non-existent-route').expect(404);
      expect(response.body.error.type).toBe('not_found');
    });
  });
});
