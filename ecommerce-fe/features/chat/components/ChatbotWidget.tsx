'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Loader2,
  Send,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  DEFAULT_QUICK_REPLIES,
  defaultChatProvider,
} from '@/features/chat/chat-engine';
import type { ChatIntentKey, ChatMessage, ChatProvider } from '@/features/chat/types';
import { OrderStatusBadge } from '@/components/StatusBadge';
import { ProductImage } from '@/components/ProductImage';
import { formatDateTime, formatVnd } from '@/lib/format';

const MASCOT_SRC = '/images/chatbot-mascot.png';
const HIDDEN_PREFIXES = ['/wms', '/login', '/register'];

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createWelcomeMessage(fullName?: string | null): ChatMessage {
  const nameText = fullName ? ` ${fullName}` : '';
  return {
    id: 'welcome',
    role: 'bot',
    createdAt: new Date().toISOString(),
    text: `Xin chào${nameText}! Mình là Trợ lý ECom. Bạn cần mình tìm sản phẩm, kiểm tra đơn hàng, giỏ hàng hay xem mã giảm giá?`,
    quickReplies: DEFAULT_QUICK_REPLIES,
  };
}

function readStoredMessages(storageKey: string): ChatMessage[] | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ChatMessage[];
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredMessages(storageKey: string, messages: ChatMessage[]): void {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
  } catch {
    // Bỏ qua nếu sessionStorage đầy hoặc bị chặn
  }
}

function MascotAvatar({
  size = 'sm',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'lg'
      ? 'h-14 w-14'
      : size === 'md'
        ? 'h-9 w-9'
        : 'h-7 w-7';

  const iconSize =
    size === 'lg'
      ? 'h-7 w-7'
      : size === 'md'
        ? 'h-5 w-5'
        : 'h-4 w-4';

  if (imgFailed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-[6px] border border-ink bg-accent text-white ${dims} ${className}`}
      >
        <Bot className={iconSize} strokeWidth={1.75} />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={MASCOT_SRC}
      alt="Trợ lý ECom"
      className={`shrink-0 rounded-[6px] bg-surface object-contain ${
        size === 'lg' ? 'p-0.5' : 'p-[1px]'
      } ${dims} ${className}`}
      onError={() => setImgFailed(true)}
    />
  );
}

interface ChatbotWidgetProps {
  /** Cho phép truyền provider khác ở Giai đoạn 2 (AI Agent) mà không cần sửa giao diện */
  provider?: ChatProvider;
}

export function ChatbotWidget({ provider = defaultChatProvider }: ChatbotWidgetProps) {
  const pathname = usePathname();
  const { user, loading: authLoading } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const userScopeKey = authLoading ? null : user ? `user-${user.user_id}` : 'guest';
  const storageKey = userScopeKey ? `ecom_chat_history_${userScopeKey}` : null;

  const [messagesByScope, setMessagesByScope] = useState<Record<string, ChatMessage[]>>({});
  const hydratedKeysRef = useRef<Set<string>>(new Set());
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeScope = userScopeKey ?? 'guest';
  const messages = useMemo(() => {
    const existing = messagesByScope[activeScope];
    if (existing && existing.length > 0) return existing;
    return [createWelcomeMessage(user?.full_name)];
  }, [activeScope, messagesByScope, user?.full_name]);

  const isHiddenRoute = useMemo(() => {
    if (!pathname) return false;
    return HIDDEN_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }, [pathname]);

  // Hydrate lịch sử từ sessionStorage theo từng tài khoản (tự tách riêng khi đổi user)
  useEffect(() => {
    if (!storageKey || !userScopeKey) return;
    if (hydratedKeysRef.current.has(userScopeKey)) return;
    hydratedKeysRef.current.add(userScopeKey);

    const saved = readStoredMessages(storageKey);
    if (!saved) return;

    queueMicrotask(() => {
      setMessagesByScope((prev) => {
        if (prev[userScopeKey]?.length) return prev;
        return { ...prev, [userScopeKey]: saved };
      });
    });
  }, [storageKey, userScopeKey]);

  // Lưu lịch sử mỗi khi có tin nhắn mới
  useEffect(() => {
    if (!storageKey || !userScopeKey) return;
    const current = messagesByScope[userScopeKey];
    if (current && current.length > 0) {
      writeStoredMessages(storageKey, current);
    }
  }, [messagesByScope, storageKey, userScopeKey]);

  // Tự cuộn xuống tin nhắn mới nhất khi mở hoặc có tin nhắn mới
  useEffect(() => {
    if (!isOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, messages, sending]);

  // Focus ô nhập khi mở cửa sổ chat
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const handleSend = useCallback(
    async (rawText: string, intent?: ChatIntentKey) => {
      const trimmed = rawText.trim();
      if (!trimmed || sending) return;

      const scope = userScopeKey ?? 'guest';
      const userMsg: ChatMessage = {
        id: createMessageId(),
        role: 'user',
        text: trimmed,
        createdAt: new Date().toISOString(),
      };

      const baseHistory = messagesByScope[scope]?.length
        ? messagesByScope[scope]
        : [createWelcomeMessage(user?.full_name)];

      setMessagesByScope((prev) => ({
        ...prev,
        [scope]: [...baseHistory, userMsg],
      }));
      setInput('');
      setSending(true);

      try {
        const reply = await provider.sendMessage(trimmed, {
          user,
          history: [...baseHistory, userMsg],
          intent,
        });
        const botMsg: ChatMessage = {
          ...reply,
          id: createMessageId(),
          role: 'bot',
          createdAt: new Date().toISOString(),
        };
        setMessagesByScope((prev) => ({
          ...prev,
          [scope]: [...(prev[scope] ?? baseHistory), botMsg],
        }));
      } catch {
        const fallbackMsg: ChatMessage = {
          id: createMessageId(),
          role: 'bot',
          text: 'Xin lỗi, mình đang gặp chút gián đoạn khi xử lý yêu cầu. Bạn thử lại giúp mình nhé!',
          createdAt: new Date().toISOString(),
          quickReplies: DEFAULT_QUICK_REPLIES,
        };
        setMessagesByScope((prev) => ({
          ...prev,
          [scope]: [...(prev[scope] ?? baseHistory), fallbackMsg],
        }));
      } finally {
        setSending(false);
      }
    },
    [messagesByScope, provider, sending, user, userScopeKey]
  );

  const handleClearHistory = () => {
    const scope = userScopeKey ?? 'guest';
    const reset = [createWelcomeMessage(user?.full_name)];
    setMessagesByScope((prev) => ({ ...prev, [scope]: reset }));
    if (storageKey) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // Bỏ qua
      }
    }
  };

  const handleCopyVoucher = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 1800);
    } catch {
      // Fallback: không làm gì nếu trình duyệt chặn clipboard
    }
  };

  if (isHiddenRoute) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {/* Cửa sổ Chat khi mở — Modern Technical Blueprint */}
      {isOpen ? (
        <section
          aria-label="Cửa sổ chat hỗ trợ khách hàng"
          className="relative flex h-[540px] max-h-[calc(100vh-6.5rem)] w-[370px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[8px] border border-ink bg-surface shadow-[4px_4px_0_var(--bp-ink)]"
        >
          {/* Header phẳng sắc nét chuẩn Blueprint */}
          <header className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="relative shrink-0">
                <MascotAvatar size="md" className="border border-line" />
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-[2px] border border-surface bg-success"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="bp-index text-[10px] text-accent">01</span>
                  <span className="h-px w-3 bg-line" />
                  <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                    Support
                  </span>
                </div>
                <p className="truncate font-display text-sm font-bold leading-tight text-ink">
                  Trợ lý ECom
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <span className="mr-1 hidden rounded-[4px] border border-success/25 bg-success/5 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-success sm:inline-block">
                Online
              </span>
              <button
                type="button"
                onClick={handleClearHistory}
                title="Xóa lịch sử trò chuyện"
                aria-label="Xóa lịch sử trò chuyện"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-transparent text-ink-muted transition-colors hover:border-line hover:bg-canvas hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Thu gọn"
                aria-label="Đóng cửa sổ chat"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-transparent text-ink-muted transition-colors hover:border-line hover:bg-canvas hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </header>

          {/* Danh sách tin nhắn */}
          <div className="chat-scroll flex-1 space-y-3 overflow-y-auto bg-canvas px-3.5 py-3.5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser ? (
                    <MascotAvatar size="sm" className="mt-0.5 border border-line" />
                  ) : null}

                  <div
                    className={`flex max-w-[84%] flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    {/* Nội dung văn bản */}
                    <div
                      className={`whitespace-pre-line rounded-[8px] border px-3 py-2 text-[13px] leading-relaxed ${
                        isUser
                          ? 'border-ink bg-accent text-white'
                          : 'border-line bg-surface text-ink'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {/* Thẻ sản phẩm */}
                    {msg.products && msg.products.length > 0 ? (
                      <div className="w-full space-y-1.5">
                        {msg.products.map((p) => (
                          <Link
                            key={p.productId}
                            href={`/products/${p.slug}`}
                            onClick={() => setIsOpen(false)}
                            className="flex items-center gap-2.5 rounded-[8px] border border-line bg-surface p-2 transition-colors hover:border-accent"
                          >
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[6px] border border-line bg-canvas">
                              <ProductImage
                                src={p.thumbnailUrl}
                                alt={p.name}
                                className="h-full w-full"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-ink">
                                {p.name}
                              </p>
                              <p className="font-mono text-xs font-medium text-accent tabular-nums">
                                {p.minPrice === p.maxPrice
                                  ? formatVnd(p.minPrice)
                                  : `${formatVnd(p.minPrice)} – ${formatVnd(p.maxPrice)}`}
                              </p>
                              <p
                                className={`font-mono text-[10px] font-medium ${
                                  p.availableStock > 0 ? 'text-success' : 'text-danger'
                                }`}
                              >
                                {p.availableStock > 0
                                  ? `Còn ${p.availableStock}`
                                  : 'Hết hàng'}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    ) : null}

                    {/* Thẻ đơn hàng */}
                    {msg.orders && msg.orders.length > 0 ? (
                      <div className="w-full space-y-1.5">
                        {msg.orders.map((o) => (
                          <Link
                            key={o.orderCode}
                            href={`/orders/${o.orderCode}`}
                            onClick={() => setIsOpen(false)}
                            className="block rounded-[8px] border border-line bg-surface p-2.5 transition-colors hover:border-accent"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-xs font-medium text-ink tabular-nums">
                                {o.orderCode}
                              </span>
                              <OrderStatusBadge status={o.orderStatus} />
                            </div>
                            <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                              <span>
                                {o.itemCount} sản phẩm • {o.paymentMethod}
                              </span>
                              <span className="font-mono font-medium text-accent tabular-nums">
                                {formatVnd(o.totalAmount)}
                              </span>
                            </div>
                            <p className="mt-1 font-mono text-[10px] text-ink-muted tabular-nums">
                              {formatDateTime(o.createdAt)}
                              {o.trackingCode ? ` • ${o.trackingCode}` : ''}
                            </p>
                          </Link>
                        ))}
                      </div>
                    ) : null}

                    {/* Thẻ tóm tắt giỏ hàng */}
                    {msg.cartSummary ? (
                      <div className="w-full rounded-[8px] border border-line bg-surface p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-medium text-ink">
                            <ShoppingCart className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                            {msg.cartSummary.totalItemsCount} mặt hàng ({msg.cartSummary.totalQuantity} món)
                          </span>
                          <span className="font-mono font-medium text-accent tabular-nums">
                            {formatVnd(msg.cartSummary.subtotal)}
                          </span>
                        </div>
                        {msg.cartSummary.warningItems.length > 0 ? (
                          <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[11px] text-warning">
                            {msg.cartSummary.warningItems.map((w, idx) => (
                              <li key={`${w.name}-${idx}`} className="flex items-start gap-1">
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={1.75} />
                                <span>
                                  {w.name}:{' '}
                                  {w.warningCode === 'OUT_OF_STOCK'
                                    ? 'đã hết hàng'
                                    : w.warningCode === 'SKU_UNAVAILABLE'
                                      ? 'ngừng kinh doanh'
                                      : `chỉ còn ${w.availableStock} (bạn chọn ${w.requestedQty})`}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Thẻ voucher */}
                    {msg.vouchers && msg.vouchers.length > 0 ? (
                      <div className="w-full space-y-1.5">
                        {msg.vouchers.map((v) => {
                          const discountText =
                            v.discountType === 'PERCENTAGE'
                              ? `Giảm ${v.discountValue}%${v.maxDiscount ? ` (tối đa ${formatVnd(v.maxDiscount)})` : ''}`
                              : `Giảm ${formatVnd(v.discountValue)}`;
                          const copied = copiedCode === v.code;

                          return (
                            <div
                              key={v.voucherId}
                              className="flex items-center justify-between gap-2 rounded-[8px] border border-line bg-surface p-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <Tag className="h-3 w-3 shrink-0 text-accent" strokeWidth={1.75} />
                                  <span className="truncate font-mono text-xs font-medium text-ink">
                                    {v.code}
                                  </span>
                                  <span
                                    className={`rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                                      v.scope === 'SHIPPING'
                                        ? 'border-success/25 bg-success/5 text-success'
                                        : 'border-accent/25 bg-accent/5 text-accent'
                                    }`}
                                  >
                                    {v.scope === 'SHIPPING' ? 'SHIP' : 'ORDER'}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] font-medium text-ink">
                                  {discountText}
                                </p>
                                <p className="text-[10px] text-ink-muted">
                                  {v.isEligible
                                    ? `Đơn tối thiểu ${formatVnd(v.minOrderValue)} • Đủ điều kiện`
                                    : `Mua thêm ${formatVnd(v.shortfallAmount)} để dùng`}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopyVoucher(v.code)}
                                className="flex shrink-0 items-center gap-1 rounded-[6px] border border-line bg-canvas px-2 py-1 text-[11px] font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                              >
                                {copied ? (
                                  <>
                                    <Check className="h-3 w-3 text-success" strokeWidth={1.75} />
                                    Đã chép
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" strokeWidth={1.75} />
                                    Chép
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Nút dẫn hướng (Link actions) */}
                    {msg.actions && msg.actions.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.actions.map((action) => (
                          <Link
                            key={`${msg.id}-${action.href}-${action.label}`}
                            href={action.href}
                            onClick={() => setIsOpen(false)}
                            className={`inline-flex items-center rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors ${
                              action.variant === 'primary'
                                ? 'bp-tactile bg-accent text-white hover:bg-accent-hover'
                                : 'border border-line bg-surface text-ink hover:border-accent hover:text-accent'
                            }`}
                          >
                            {action.label}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {sending ? (
              <div className="flex items-start gap-2">
                <MascotAvatar size="sm" className="mt-0.5 border border-line" />
                <div className="flex items-center gap-1.5 rounded-[8px] border border-line bg-surface px-3 py-2 text-xs text-ink-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" strokeWidth={1.75} />
                  Đang tra cứu...
                </div>
              </div>
            ) : null}

            <div ref={scrollEndRef} />
          </div>

          {/* Quick Replies — chip chữ nhật bo góc 6px chuẩn Blueprint, wrap gọn gàng */}
          <div className="border-t border-line bg-surface px-3 py-2.5">
            <div className="mb-1.5 flex items-center gap-1.5">
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                Thao tác nhanh
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_QUICK_REPLIES.map((qa) => (
                <button
                  key={qa.id}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(qa.prompt, qa.intent)}
                  className="rounded-[6px] border border-line bg-canvas px-2 py-1 text-[11px] font-medium text-ink transition-colors hover:border-accent hover:bg-accent/5 hover:text-accent focus-visible:border-accent focus-visible:outline-none disabled:opacity-50"
                >
                  {qa.label}
                </button>
              ))}
            </div>
          </div>

          {/* Thanh nhập tin nhắn */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend(input);
            }}
            className="flex items-center gap-2 border-t border-line bg-surface px-3 py-2.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Hỏi sản phẩm, đơn ORD-..., voucher..."
              className="h-9 flex-1 rounded-[6px] border border-line-input bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/20 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Gửi tin nhắn"
              className="bp-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-accent text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:border-line disabled:bg-canvas disabled:text-ink-muted disabled:shadow-none"
            >
              <Send className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </form>
        </section>
      ) : null}

      {/* Trạng thái đóng: Bong bóng chào + Nút mở chat vuông bo góc 8px đồng bộ logo ECom Core */}
      <div className="flex items-end gap-2.5">
        {!isOpen && showGreeting ? (
          <div className="relative max-w-[220px] rounded-[8px] border border-ink bg-surface px-3 py-2 pr-7 text-xs text-ink shadow-[3px_3px_0_var(--bp-ink)]">
            <button
              type="button"
              onClick={() => setShowGreeting(false)}
              aria-label="Ẩn lời chào"
              className="absolute right-1.5 top-1.5 rounded-[4px] p-0.5 text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
            >
              <X className="h-3 w-3" strokeWidth={1.75} />
            </button>
            <p className="font-display text-xs font-bold text-ink">Cần hỗ trợ nhanh?</p>
            <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
              Tra cứu đơn, voucher &amp; sản phẩm.
            </p>
          </div>
        ) : null}

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsOpen((prev) => !prev);
              setShowGreeting(false);
            }}
            aria-label={isOpen ? 'Đóng trợ lý ECom' : 'Mở trợ lý ECom'}
            className={`bp-tactile flex h-14 w-14 items-center justify-center overflow-hidden rounded-[8px] ${
              isOpen ? 'bg-accent text-white hover:bg-accent-hover' : 'bg-surface hover:bg-canvas'
            }`}
          >
            {isOpen ? (
              <X className="h-5 w-5" strokeWidth={2} />
            ) : (
              <MascotAvatar size="lg" className="!h-12 !w-12" />
            )}
          </button>
          {!isOpen ? (
            <span
              className="pointer-events-none absolute -right-1 -top-1 h-3 w-3 rounded-[3px] border border-ink bg-success"
              aria-hidden="true"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
