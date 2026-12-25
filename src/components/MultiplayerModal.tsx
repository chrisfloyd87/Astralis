import React, { useState } from 'react';
import { Radio, Send, Users, X } from 'lucide-react';
import type { ChatMessage, RemotePilotState, StarSystem } from '../types/game';

interface MultiplayerModalProps {
  connected: boolean;
  roomCode: string;
  callsign: string;
  universeSeed: string;
  remotePilots: RemotePilotState[];
  systems: StarSystem[];
  chatMessages: ChatMessage[];
  onJoinRoom: (roomCode: string, callsign: string) => void;
  onSendChat: (text: string) => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  connected,
  roomCode,
  callsign,
  universeSeed,
  remotePilots,
  systems,
  chatMessages,
  onJoinRoom,
  onSendChat,
  onClose,
}) => {
  const [roomInput, setRoomInput] = useState(roomCode);
  const [nameInput, setNameInput] = useState(callsign);
  const [chatInput, setChatInput] = useState('');

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomInput.trim()) return;
    onJoinRoom(roomInput.trim().toUpperCase(), nameInput.trim() || 'Commander');
  };

  const handleChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/85 p-4 md:p-6">
      <div className="w-full max-w-4xl max-h-[85vh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display text-lg font-bold text-white">Co-Op Squadron &amp; Comms</h2>
            <span className={`text-xs font-mono-tabular ${connected ? 'text-emerald-400' : 'text-amber-400'}`}>
              {connected ? `Connected · Room ${roomCode}` : 'Reconnecting'}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close multiplayer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-hidden">
          {/* Left: Room Connection & Active Wingmen */}
          <div className="md:col-span-5 p-5 border-b md:border-b-0 md:border-r border-slate-800 space-y-5 overflow-y-auto">
            <form onSubmit={handleJoin} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Pilot Callsign</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={24}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Squadron Room Code (share with friends)</label>
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                  maxLength={16}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-tabular text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                Join / Switch Room
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Friends entering room <strong className="text-slate-300">{roomCode}</strong> share universe seed{' '}
                <strong className="text-slate-300">{universeSeed}</strong> and appear live in 3D space.
              </p>
            </form>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Wingmen Online ({remotePilots.length + 1})
              </h3>
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
                <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-cyan-300">{callsign} (You)</span>
                  <span className="text-slate-400">Local</span>
                </div>
                {remotePilots.map((p) => {
                  const sysName = systems.find((s) => s.id === p.systemId)?.name || p.systemId;
                  return (
                    <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-100">{p.callsign}</span>
                      <span className="text-slate-400 font-mono-tabular">{sysName}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Live Subspace Chat */}
          <div className="md:col-span-7 flex flex-col min-h-[300px] bg-[#060b16]">
            <div className="px-4 py-2.5 border-b border-slate-800 flex items-center gap-2 text-xs text-slate-400">
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              <span>Subspace Squadron Channel</span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {chatMessages.length === 0 ? (
                <div className="text-xs text-slate-500">
                  Channel open. Share room code <span className="text-slate-300 font-mono-tabular">{roomCode}</span> with a friend or open a second tab to fly together in real time.
                </div>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className="text-xs space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-cyan-300">{m.sender}</span>
                      {m.systemName && <span className="text-[11px] text-slate-500">{m.systemName}</span>}
                    </div>
                    <p className="text-slate-200 leading-relaxed">{m.text}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleChat} className="p-3 border-t border-slate-800 flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={200}
                placeholder="Transmit message to squadron..."
                className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || !connected}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
