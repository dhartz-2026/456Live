import { joinRoom } from 'trystero';
import type { Room } from 'trystero';
import type { ActiveRollEvent, ActiveGiftEvent, GiftId, TableState } from '../shared/ceeLoEngine';

export type ConnectionStatus = 'connecting' | 'connected';

export type ClientIntent =
  | {
      intentId: string;
      type: 'JOIN_ROOM';
      clientId: string;
      nickname: string;
    }
  | {
      intentId: string;
      type: 'LOCK_BANK_POT';
      clientId: string;
      amount: number;
    }
  | {
      intentId: string;
      type: 'PLACE_BET';
      clientId: string;
      amount: number;
    }
  | {
      intentId: string;
      type: 'SIT_OUT';
      clientId: string;
    }
  | {
      intentId: string;
      type: 'ROLL_DICE';
      clientId: string;
    }
  | {
      intentId: string;
      type: 'PASS_BANK';
      clientId: string;
    }
  | {
      intentId: string;
      type: 'NEXT_ROUND';
      clientId: string;
    }
  | {
      intentId: string;
      type: 'REMATCH';
      clientId: string;
    }
  | {
      intentId: string;
      type: 'SEND_CHAT';
      clientId: string;
      text: string;
    }
  | {
      intentId: string;
      type: 'SEND_GIFT';
      clientId: string;
      targetId: string;
      giftId: GiftId;
    }
  | {
      intentId: string;
      type: 'REACTION';
      clientId: string;
      emoji: string;
    }
  | {
      intentId: string;
      type: 'LEAVE_ROOM';
      clientId: string;
    };

export type HostBroadcast =
  | {
      msgId: string;
      type: 'STATE_SYNC';
      state: TableState;
    }
  | {
      msgId: string;
      type: 'ROLL_STARTED';
      roll: ActiveRollEvent;
      state: TableState;
    }
  | {
      msgId: string;
      type: 'GIFT_SENT';
      gift: ActiveGiftEvent;
    }
  | {
      msgId: string;
      type: 'REACTION';
      reaction: {
        id: string;
        emoji: string;
        playerId: string;
        playerName: string;
      };
    }
  | {
      msgId: string;
      type: 'ERROR';
      targetClientId: string;
      message: string;
    };

export interface P2PRoomConnection {
  sendIntent: (intent: ClientIntent) => void;
  broadcastFromHost: (payload: HostBroadcast) => void;
  close: () => void;
}

const APP_ID = '456-live-ceelo-banker-v1';

export function makeIntentId(): string {
  return `i-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function makeBroadcastId(): string {
  return `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createP2PRoomConnection(params: {
  roomCode: string;
  clientId: string;
  isHost: boolean;
  onStatusChange: (status: ConnectionStatus) => void;
  onIntentReceived: (intent: ClientIntent, peerId: string) => void;
  onBroadcastReceived: (payload: HostBroadcast) => void;
  onPeerConnected: (peerId: string) => void;
  onPeerDisconnected: (peerId: string) => void;
}): P2PRoomConnection {
  const {
    roomCode,
    isHost,
    onStatusChange,
    onIntentReceived,
    onBroadcastReceived,
    onPeerConnected,
    onPeerDisconnected,
  } = params;

  let closed = false;
  const seenIntentIds = new Set<string>();
  const seenBroadcastIds = new Set<string>();

  const rememberId = (set: Set<string>, id: string): boolean => {
    if (!id) return true;
    if (set.has(id)) return false;
    set.add(id);
    if (set.size > 300) {
      const first = set.values().next().value;
      if (first) set.delete(first);
    }
    return true;
  };

  onStatusChange('connecting');

  // 1. Serverless WebRTC over Nostr public relays via Trystero (zero API keys / zero backend)
  let room: Room | null = null;
  let sendTrysteroIntent: ((data: ClientIntent) => Promise<void>) | null = null;
  let sendTrysteroBroadcast: ((data: HostBroadcast) => Promise<void>) | null = null;

  try {
    room = joinRoom(
      {
        appId: APP_ID,
        identity: 'none',
      },
      `room-${roomCode}`
    );

    const intentAction = room.makeAction<ClientIntent>('intent');
    const syncAction = room.makeAction<HostBroadcast>('sync');

    sendTrysteroIntent = (data) => intentAction.send(data);
    sendTrysteroBroadcast = (data) => syncAction.send(data);

    room.ready
      .then(() => {
        if (!closed) {
          onStatusChange('connected');
        }
      })
      .catch(() => {
        // Relay failure never crashes the room; peers/BroadcastChannel continue working
      });

    room.onPeerJoin(({ peerId }) => {
      if (closed) return;
      onStatusChange('connected');
      onPeerConnected(peerId);
    });

    room.onPeerLeave(({ peerId }) => {
      if (closed) return;
      onPeerDisconnected(peerId);
    });

    intentAction.onMessage((data, { peerId }) => {
      if (closed || !data) return;
      if (!rememberId(seenIntentIds, data.intentId)) return;
      onIntentReceived(data, peerId);
    });

    syncAction.onMessage((data) => {
      if (closed || !data) return;
      onStatusChange('connected');
      if (!rememberId(seenBroadcastIds, data.msgId)) return;
      onBroadcastReceived(data);
    });
  } catch {
    // Fallback cleanly to BroadcastChannel if WebRTC unavailable in headless/restricted context
  }

  // 2. Same-browser-tab instant BroadcastChannel companion for multi-tab play
  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(`456live_p2p_${roomCode}`);
      bc.onmessage = (event) => {
        if (closed || !event.data) return;
        const msg = event.data as
          | { channelKind: 'intent'; data: ClientIntent }
          | { channelKind: 'sync'; data: HostBroadcast };
        if (msg.channelKind === 'intent' && isHost) {
          if (!rememberId(seenIntentIds, msg.data.intentId)) return;
          onStatusChange('connected');
          onIntentReceived(msg.data, `bc-${msg.data.clientId}`);
        } else if (msg.channelKind === 'sync' && !isHost) {
          if (!rememberId(seenBroadcastIds, msg.data.msgId)) return;
          onStatusChange('connected');
          onBroadcastReceived(msg.data);
        }
      };
    } catch {
      bc = null;
    }
  }

  return {
    sendIntent: (intent) => {
      if (closed) return;
      sendTrysteroIntent?.(intent).catch(() => {});
      try {
        bc?.postMessage({ channelKind: 'intent', data: intent });
      } catch {
        // ignore
      }
    },
    broadcastFromHost: (payload) => {
      if (closed) return;
      sendTrysteroBroadcast?.(payload).catch(() => {});
      try {
        bc?.postMessage({ channelKind: 'sync', data: payload });
      } catch {
        // ignore
      }
    },
    close: () => {
      closed = true;
      try {
        bc?.close();
      } catch {
        // ignore
      }
      room?.leave().catch(() => {});
    },
  };
}
