import { NativeModules } from 'react-native';
import type { ChatMessage } from '../src/types/models';

const CHUNK = 32 * 1024;
const SIZE = CHUNK * 10 + 5;

let mockHandler: (event: string, data: any) => void = () => {};
let mockMessages: ChatMessage[] = [];
const mockPublish = jest.fn();
jest.mock('../src/services/localServerService', () => ({
  isCloudMode: () => true,
  fetchChatMessagesServer: async () => ({ messages: mockMessages }),
  realtimeHub: {
    subscribe: (fn: any) => {
      mockHandler = fn;
      return () => {};
    },
  },
}));
jest.mock('../src/services/cloudRelayService', () => ({
  cloudRelay: { publishInbox: (...args: unknown[]) => mockPublish(...args) },
}));

const {
  downloadAttachment,
  startAttachmentTransfers,
  watchAttachment,
} = require('../src/services/attachmentService');

const native = {
  getPath: jest.fn(async () => null),
  readChunk: jest.fn(async (_id: string, index: number) => `chunk${index}`),
  writeChunk: jest.fn(async () => null),
  finishDownload: jest.fn(async () => '/files/x'),
};
NativeModules.AttachmentModule = native;

const message = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'msg_1',
  chatKey: 'a__b',
  fromUid: 'a',
  toUid: 'b',
  text: 'x',
  createdAt: 1,
  readAt: null,
  attachment: { kind: 'file', name: 'x.pdf', size: SIZE, mime: 'application/pdf' },
  ...over,
});
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
  startAttachmentTransfers('me');
});

test('downloads a file in windows, even when a chunk is repeated', async () => {
  const states: string[] = [];
  watchAttachment(message(), (s: { state: string }) => states.push(s.state));
  downloadAttachment(message());
  expect(mockPublish).toHaveBeenLastCalledWith('a', 'attachment_request', {
    messageId: 'msg_1',
    byUid: 'b',
    indexes: [0, 1, 2, 3, 4, 5, 6, 7],
  });

  for (const index of [0, 1, 1, 2, 3, 4, 5, 6, 7]) {
    mockHandler('attachment_chunk', { messageId: 'msg_1', index, data: 'x' });
    await flush();
  }
  expect(mockPublish).toHaveBeenCalledTimes(2);
  expect(mockPublish.mock.calls[1][2].indexes).toEqual([8, 9, 10]);

  for (const index of [8, 9, 10, 99]) {
    mockHandler('attachment_chunk', { messageId: 'msg_1', index, data: 'x' });
    await flush();
  }
  expect(native.finishDownload).toHaveBeenCalledTimes(1);
  expect(native.finishDownload).toHaveBeenCalledWith('msg_1', SIZE);
  expect(states[states.length - 1]).toBe('ready');
});

test('refuses a file that claims to be too big', () => {
  const big = { kind: 'file' as const, name: 'x', size: 1e9, mime: 'x' };
  downloadAttachment(message({ id: 'msg_2', attachment: big }));
  expect(mockPublish).not.toHaveBeenCalled();
});

test('sends chunks only of own messages, and only to their recipient', async () => {
  mockMessages = [message({ id: 'mine', fromUid: 'me', toUid: 'b' }), message({ id: 'theirs' })];
  mockHandler('attachment_request', { messageId: 'mine', byUid: 'b', indexes: [0, 1] });
  mockHandler('attachment_request', { messageId: 'theirs', byUid: 'b', indexes: [0] });
  mockHandler('attachment_request', { messageId: 'unknown', byUid: 'b', indexes: [0] });
  for (let i = 0; i < 5; i += 1) {
    await flush();
  }
  expect(mockPublish.mock.calls.map(c => [c[0], c[2].messageId, c[2].index])).toEqual([
    ['b', 'mine', 0],
    ['b', 'mine', 1],
  ]);
});
