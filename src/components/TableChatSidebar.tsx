import { useEffect, useRef, useState } from 'react';
import { Crown, Gift, MessageCircle, Send, X } from 'lucide-react';
import { GIFT_CATALOG, TRASH_TALK_CHIPS } from '../shared/ceeLoEngine';
import type { ChatMessage, GiftId, PlayerState } from '../shared/ceeLoEngine';

interface TableChatSidebarProps {
  messages: ChatMessage[];
  players: PlayerState[];
  bankerId: string;
  activeTurnPlayerId: string | null;
  localClientId: string | null;
  isLiveMode: boolean;
  variant?: 'desktop' | 'mobile';
  onCloseMobile?: () => void;
  onSendMessage: (senderId: string, text: string) => void;
  onSendGift: (senderId: string, targetId: string, giftId: GiftId) => void;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function TableChatSidebar({
  messages,
  players,
  bankerId,
  activeTurnPlayerId,
  localClientId,
  isLiveMode,
  variant = 'desktop',
  onCloseMobile,
  onSendMessage,
  onSendGift,
}: TableChatSidebarProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState('');
  const [giftOpen, setGiftOpen] = useState(false);

  const defaultSenderId =
    (isLiveMode && localClientId) ||
    activeTurnPlayerId ||
    bankerId ||
    players[0]?.id ||
    '';

  const [localSenderId, setLocalSenderId] = useState<string>(defaultSenderId);

  useEffect(() => {
    if (isLiveMode && localClientId) {
      setLocalSenderId(localClientId);
    } else if (
      !players.some((p) => p.id === localSenderId) &&
      defaultSenderId
    ) {
      setLocalSenderId(defaultSenderId);
    }
  }, [isLiveMode, localClientId, players, localSenderId, defaultSenderId]);

  const effectiveSenderId =
    isLiveMode && localClientId
      ? localClientId
      : players.some((p) => p.id === localSenderId)
      ? localSenderId
      : defaultSenderId;

  const recipientOptions = players.filter((p) =>
    isLiveMode ? p.id !== effectiveSenderId : true
  );
  const effectiveRecipients =
    recipientOptions.length > 0 ? recipientOptions : players;

  const [targetId, setTargetId] = useState<string>(
    effectiveRecipients[0]?.id ?? ''
  );

  useEffect(() => {
    if (
      effectiveRecipients.length > 0 &&
      !effectiveRecipients.some((p) => p.id === targetId)
    ) {
      setTargetId(effectiveRecipients[0].id);
    }
  }, [effectiveRecipients, targetId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || !effectiveSenderId) return;
    onSendMessage(effectiveSenderId, cleaned);
    setDraft('');
  };

  const handleChipClick = (chip: string) => {
    if (!effectiveSenderId) return;
    onSendMessage(effectiveSenderId, chip);
  };

  const handlePickGift = (giftId: GiftId) => {
    if (!effectiveSenderId || !targetId) return;
    onSendGift(effectiveSenderId, targetId, giftId);
    setGiftOpen(false);
  };

  return (
    <section
      aria-label="Table Chat and Gifts"
      className={
        variant === 'desktop'
          ? 'bento-card p-4 sm:p-5 bg-white/90 backdrop-blur-md flex flex-col'
          : 'flex flex-col h-full'
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100">
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle
            className="h-4 w-4 text-emerald-600 shrink-0"
            aria-hidden="true"
          />
          <h3 className="text-sm font-extrabold text-[#111817] truncate">
            Table Chat &amp; Gifts
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isLiveMode && players.length > 0 && (
            <select
              aria-label="Speaking as player"
              value={effectiveSenderId}
              onChange={(e) => setLocalSenderId(e.target.value)}
              className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-bold text-[#111817] focus:border-emerald-500 focus:outline-none cursor-pointer max-w-[118px] truncate"
            >
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  As: {p.name}
                </option>
              ))}
            </select>
          )}
          {variant === 'mobile' && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close table chat"
              className="rounded-full p-1.5 text-[#6B7280] hover:bg-gray-100 hover:text-[#111817] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Live Message Stream */}
      <div
        ref={scrollRef}
        className={`mt-3 flex-1 overflow-y-auto pr-1 space-y-2 ${
          variant === 'desktop' ? 'h-[245px]' : 'min-h-[210px] max-h-[42vh]'
        }`}
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-xs text-[#6B7280] px-4">
            Send a message, tap a banter chip, or throw a gift at the table!
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.kind === 'system') {
              return (
                <div key={msg.id} className="flex justify-center">
                  <span className="inline-block rounded-full bg-gray-100/90 border border-gray-200/80 px-3 py-1 text-[11px] font-semibold text-[#6B7280] text-center leading-snug">
                    {msg.text}
                  </span>
                </div>
              );
            }

            if (msg.kind === 'gift') {
              return (
                <div
                  key={msg.id}
                  className="rounded-xl border border-amber-200/90 bg-gradient-to-r from-amber-50/90 to-emerald-50/85 px-3 py-2 text-xs font-bold text-[#111817] shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="leading-snug">{msg.text}</span>
                    <span className="text-[10px] font-medium text-[#6B7280] tabular-nums shrink-0">
                      {formatTime(msg.timestamp)}
                    </span>
                  </div>
                </div>
              );
            }

            const isMe = isLiveMode && msg.senderId === localClientId;
            return (
              <div
                key={msg.id}
                className={`rounded-xl px-3 py-2 text-xs border ${
                  isMe
                    ? 'bg-emerald-50/75 border-emerald-200/80'
                    : 'bg-gray-50/85 border-gray-200/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="font-extrabold text-[#111817] truncate">
                      {msg.senderName}
                    </span>
                    {msg.senderIsBanker && (
                      <span
                        title="Current Banker"
                        className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 border border-amber-300/80 px-1.5 py-0 text-[10px] font-extrabold text-amber-900 shrink-0"
                      >
                        <Crown className="h-2.5 w-2.5 text-amber-600" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#6B7280] tabular-nums shrink-0">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#111817] break-words leading-snug">
                  {msg.text}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* 1-Tap Trash-Talk / Banter Pills */}
      <div className="mt-3 pt-2.5 border-t border-gray-100">
        <div
          aria-label="Quick trash-talk banter chips"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        >
          {TRASH_TALK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleChipClick(chip)}
              className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111817] hover:border-emerald-300 hover:bg-emerald-50/70 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Gift Popover (Anchored cleanly above input row) */}
      {giftOpen && (
        <div
          role="dialog"
          aria-label="Send animated table gift"
          className="mt-2 rounded-2xl border border-emerald-200 bg-white p-3 shadow-md space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#111817]">
              🎁 Send Gift to Seat
            </span>
            <button
              type="button"
              onClick={() => setGiftOpen(false)}
              className="text-[11px] font-semibold text-[#6B7280] hover:text-[#111817] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {/* Target player selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {effectiveRecipients.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTargetId(p.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  targetId === p.id
                    ? 'bg-[#18181B] text-white'
                    : 'bg-gray-100 text-[#111817] hover:bg-gray-200'
                }`}
              >
                {p.name}
                {p.id === bankerId ? ' 👑' : ''}
              </button>
            ))}
          </div>

          {/* 5 Gifts grid */}
          <div className="grid grid-cols-1 gap-1.5">
            {GIFT_CATALOG.map((gift) => (
              <button
                key={gift.id}
                type="button"
                onClick={() => handlePickGift(gift.id)}
                className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50/80 px-3 py-1.5 text-left hover:border-emerald-300 hover:bg-emerald-50/70 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-[#111817]">
                  <span className="text-base">{gift.emoji}</span>
                  <span>{gift.name}</span>
                </span>
                <span className="text-[11px] font-medium text-[#6B7280] truncate">
                  {gift.tagline}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input + Gift Button */}
      <form onSubmit={handleSubmit} className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setGiftOpen((o) => !o)}
          aria-label="Open gift selector"
          aria-expanded={giftOpen}
          className={`h-9 w-9 rounded-full border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
            giftOpen
              ? 'bg-amber-100 border-amber-300 text-amber-800'
              : 'bg-gray-50 border-gray-200 text-[#111817] hover:bg-amber-50 hover:border-amber-200'
          }`}
          title="Send animated table gift"
        >
          <Gift className="h-4 w-4" aria-hidden="true" />
        </button>

        <input
          type="text"
          maxLength={220}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Say something to the table…"
          aria-label="Chat message"
          className="flex-1 min-w-0 h-9 rounded-full border border-gray-200 bg-gray-50/80 px-3.5 text-xs font-medium text-[#111817] placeholder:text-gray-400 focus:bg-white focus:border-emerald-500 focus:outline-none"
        />

        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Send chat message"
          className="h-9 px-3.5 rounded-full bg-[#059669] text-white text-xs font-bold hover:bg-[#047857] disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Send</span>
        </button>
      </form>
    </section>
  );
}
