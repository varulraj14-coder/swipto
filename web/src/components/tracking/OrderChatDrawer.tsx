'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import toast from 'react-hot-toast';
import type { OrderChatMessageDto } from '@/shared/types';
import { SOCKET_EVENTS } from '@/shared/types';
import type { Socket } from 'socket.io-client';

const QUICK_REPLIES = [
  'Please call when near',
  'Leave at the gate',
  "I'm coming downstairs",
  'Ring the bell twice',
];

interface OrderChatDrawerProps {
  open: boolean;
  onClose: () => void;
  orderId: string;
  partnerName: string;
  currentUserId: string;
  socket: Socket | null;
  fetcher: {
    get: <T>(path: string) => Promise<T>;
    post: <T>(path: string, body: unknown) => Promise<T>;
  };
  closed?: boolean;
  quickReplies?: string[];
}

export function OrderChatDrawer({
  open,
  onClose,
  orderId,
  partnerName,
  currentUserId,
  socket,
  fetcher,
  closed = false,
  quickReplies = QUICK_REPLIES,
}: OrderChatDrawerProps) {
  const [messages, setMessages] = useState<OrderChatMessageDto[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    fetcher
      .get<{ success: true; messages: OrderChatMessageDto[] }>(`/orders/${orderId}/chat`)
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [open, orderId, fetcher]);

  useEffect(() => {
    if (!open || !socket) return;
    const onMsg = (msg: OrderChatMessageDto) => {
      if (msg.orderId !== orderId) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };
    socket.on(SOCKET_EVENTS.ORDER_CHAT_MESSAGE, onMsg);
    return () => {
      socket.off(SOCKET_EVENTS.ORDER_CHAT_MESSAGE, onMsg);
    };
  }, [open, socket, orderId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, open]);

  if (!open) return null;

  const send = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || sending || closed) return;
    setSending(true);
    try {
      const res = await fetcher.post<{ success: true; message: OrderChatMessageDto }>(
        `/orders/${orderId}/chat`,
        { message: trimmed },
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
      );
      setText('');
    } catch (err) {
      toast.error((err as Error).message || 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/40 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Order Chat"
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E8E8E8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E8E8E8] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-[#161616]">Chat with {partnerName}</h2>
            <p className="text-[11px] text-[#737373]">Order-specific secure conversation</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="w-8 h-8 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#F7F8FA]">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-[#737373] py-10">
              No messages yet. Say hello or pick a quick reply below.
            </p>
          ) : (
            messages.map((m) => {
              const mine = m.senderId === currentUserId;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] px-3.5 py-2 rounded-[12px] text-[13px] ${
                      mine
                        ? 'bg-[#008749] text-white'
                        : 'bg-white border border-[#E8E8E8] text-[#161616]'
                    }`}
                  >
                    {!mine && (
                      <span className="block text-[10px] font-bold text-[#006B39] mb-0.5">
                        {m.senderName}
                      </span>
                    )}
                    <p>{m.message}</p>
                  </div>
                  <span className="text-[10px] text-[#737373] mt-0.5 tabular-nums">
                    {new Date(m.createdAt).toLocaleTimeString('en-IN', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {!closed && (
          <div className="p-3 border-t border-[#E8E8E8] space-y-2 bg-white">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {quickReplies.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  onClick={() => void send(qr)}
                  className="px-2.5 py-1 rounded-full bg-[#EFFAF3] border border-[#CFEBD9] text-[#006B39] text-[11px] font-semibold whitespace-nowrap cursor-pointer hover:bg-[#DFF3E7]"
                >
                  {qr}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(text);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={600}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                aria-label="Send message"
                className="px-3.5 py-2 bg-[#008749] hover:bg-[#006B39] disabled:opacity-50 text-white rounded-[10px] flex items-center justify-center cursor-pointer"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
