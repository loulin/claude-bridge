import { describe, beforeEach, it, expect } from '@jest/globals';
import { ApiConverter } from '../src/converter';
import { ClaudeRequest, OpenAIResponse, Config, APIError } from '../src/types';

const mockConfig: Config = {
    url: 'https://api.example.com/v1',
    apiKey: 'test-key',
    model: 'test-model',
    maxTokens: 8000,
    port: 8000,
    host: 'localhost',
    timeout: 30,
    logLevel: 'info',
};

describe('ApiConverter', () => {
    let converter: ApiConverter;

    beforeEach(() => {
        converter = new ApiConverter(mockConfig);
    });

    describe('claudeToOpenAI', () => {
        it('should convert a basic Claude request to OpenAI format', () => {
            const claudeRequest: ClaudeRequest = {
                model: 'claude-model',
                messages: [{ role: 'user', content: 'Hello' }],
                max_tokens: 100,
            };

            const openaiRequest = converter.claudeToOpenAI(claudeRequest);

            expect(openaiRequest.model).toBe(mockConfig.model); // Should use the bridge's model
            expect(openaiRequest.messages).toEqual([{ role: 'user', content: 'Hello' }]);
            expect(openaiRequest.max_tokens).toBe(100);
        });

        it('should correctly remove the cache_control field from system messages', () => {
            const claudeRequest: ClaudeRequest = {
                model: 'claude-model',
                system: [{ type: 'text', text: 'System prompt' }, { type: 'cache_control', value: 'ephemeral' }] as any,
                messages: [{ role: 'user', content: 'Hello' }],
                max_tokens: 100,
            };

            const openaiRequest = converter.claudeToOpenAI(claudeRequest);

            expect(openaiRequest.messages[0].role).toBe('system');
            expect(openaiRequest.messages[0].content).toBe('System prompt');
        });
    });

    describe('openAIToClaude', () => {
        it('should convert a basic OpenAI response to Claude format', () => {
            const openaiResponse: OpenAIResponse = {
                id: 'openai-id',
                object: 'chat.completion',
                created: Math.floor(Date.now() / 1000),
                model: 'gpt-4',
                choices: [
                    {
                        index: 0,
                        message: { role: 'assistant', content: 'Hi there' },
                        finish_reason: 'stop',
                    },
                ],
                usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
            };

            const claudeResponse = converter.openAIToClaude(openaiResponse, 'claude-model');

            expect(claudeResponse.id).toBe('openai-id');
            expect(claudeResponse.model).toBe('claude-model');
            expect(claudeResponse.content[0].type).toBe('text');
            expect((claudeResponse.content[0] as any).text).toBe('Hi there');
            expect(claudeResponse.stop_reason).toBe('end_turn');
        });

        it('should throw an APIError if the OpenAI response is invalid', () => {
            const invalidResponse: any = { error: { message: 'Something went wrong' } };
            expect(() => converter.openAIToClaude(invalidResponse, 'claude-model')).toThrow(APIError);
        });
    });
});
