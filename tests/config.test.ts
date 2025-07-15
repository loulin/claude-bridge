import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import { ConfigManager } from '../src/config';
import { ConfigError } from '../src/types';
import inquirer from 'inquirer';

// Mock fetch
const mockFetchImpl = jest.fn<typeof fetch>();
global.fetch = mockFetchImpl;

// Mock inquirer
jest.mock('inquirer', () => ({
  prompt: jest.fn(),
}));

const mockFetch = mockFetchImpl;
const mockInquirer = jest.mocked(inquirer.prompt);

describe('ConfigManager', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset process.argv before each test
    process.argv = ['node', 'index.js'];
  });

  it('should parse basic CLI arguments correctly', async () => {
    process.argv.push(
      '-u', 'https://api.example.com/v1',
      '-m', 'test-model',
      '-k', 'test-key'
    );
    const config = await ConfigManager.fromCLI();
    expect(config.url).toBe('https://api.example.com/v1');
    expect(config.model).toBe('test-model');
    expect(config.apiKey).toBe('test-key');
  });

  it('should throw ConfigError for missing required arguments', async () => {
    await expect(ConfigManager.fromCLI()).rejects.toThrow(ConfigError);
  });

  describe('Interactive Model Selection', () => {
    it('should prompt for model selection if -m is not provided', async () => {
      process.argv.push('-u', 'https://api.example.com/v1', '-k', 'test-key');

      const mockModels = [
        { id: 'model-1', features: ['function-calling'] },
        { id: 'model-2', features: [] },
        { id: 'model-3', features: ['function-calling'] },
      ];
      mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ data: mockModels }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }));

      mockInquirer.mockResolvedValueOnce({ selectedModel: 'model-3' });

      const config = await ConfigManager.fromCLI();

      expect(mockFetch).toHaveBeenCalledWith('https://api.example.com/v1/models', expect.any(Object));
      expect(mockInquirer).toHaveBeenCalled();
      expect(config.model).toBe('model-3');
    });
  });

  describe('Max Tokens Auto-Detection', () => {
    it('should auto-detect max_tokens using max_output_tokens', async () => {
        process.argv.push('-u', 'https://api.example.com/v1', '-m', 'test-model', '-k', 'test-key');

        const mockModels = [{ id: 'test-model', max_output_tokens: 8000 }];
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ data: mockModels }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        }));

        const config = await ConfigManager.fromCLI();
        expect(config.maxTokens).toBe(8000);
    });

    it('should use 90% of context_size as a fallback', async () => {
        process.argv.push('-u', 'https://api.example.com/v1', '-m', 'test-model', '-k', 'test-key');

        const mockModels = [{ id: 'test-model', context_size: 10000 }];
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ data: mockModels }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        }));

        const config = await ConfigManager.fromCLI();
        expect(config.maxTokens).toBe(9000);
    });

    it('should be overridden by a user-provided value', async () => {
        process.argv.push('-u', 'https://api.example.com/v1', '-m', 'test-model', '-k', 'test-key', '--max-tokens', '5000');

        const config = await ConfigManager.fromCLI();
        expect(config.maxTokens).toBe(5000);
        expect(mockFetch).not.toHaveBeenCalled(); // Should not attempt to auto-detect
    });
  });
});
