/**
 * @fileoverview Role-restricted Administrator Dashboard (FR-ADM-01..05).
 * Provides explorer account moderation (rename, enable/disable, JWT `token_version`
 * session revocation), leaderboard entry removal, and aggregate per-level telemetry.
 */
import {
  ArrowLeft,
  BarChart3,
  Check,
  Edit3,
  KeyRound,
  Shield,
  Trash2,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { oceanAudio } from '../audio/oceanAudio';
import { OceanBackdrop } from '../components/OceanBackdrop';
import type {
  AdminLeaderboardEntry,
  AdminStatsResponse,
  AdminUserSummary,
  AuthUser,
  LevelConfig,
} from '../types/game';

interface AdminDashboardPageProps {
  currentUser: AuthUser;
  levels: LevelConfig[];
}

/** Renders administrative analytics, user account controls, and leaderboard moderation tools. */
export function AdminDashboardPage({ currentUser, levels }: AdminDashboardPageProps) {
  const navigate = useNavigate();
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [boardLevel, setBoardLevel] = useState(1);
  const [boardEntries, setBoardEntries] = useState<AdminLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const loadData = useCallback(async (lvl: number) => {
    setLoading(true);
    try {
      const [usersRes, statsRes, boardRes] = await Promise.all([
        api.adminListUsers(),
        api.adminGetStats(),
        api.adminGetLeaderboard(lvl),
      ]);
      setUsers(usersRes.users);
      setStats(statsRes);
      setBoardEntries(boardRes.entries);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to load admin data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(boardLevel);
  }, [loadData, boardLevel]);

  const handleRevoke = async (userId: number, username: string) => {
    try {
      const res = await api.adminRevokeSessions(userId, false);
      setBanner({
        type: 'ok',
        text: `Revoked active sessions for "${username}" (token version ${res.user.token_version}).`,
      });
      await loadData(boardLevel);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to revoke sessions.',
      });
    }
  };

  const handleToggleActive = async (target: AdminUserSummary) => {
    try {
      await api.adminSetUserStatus(target.id, !target.is_active);
      setBanner({
        type: 'ok',
        text: `${target.is_active ? 'Disabled' : 'Re-enabled'} explorer "${target.username}".`,
      });
      await loadData(boardLevel);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to update account status.',
      });
    }
  };

  const handleRenameSubmit = async (userId: number) => {
    try {
      const res = await api.adminRenameUser(userId, renameValue.trim());
      setEditingUserId(null);
      setBanner({
        type: 'ok',
        text: `Explorer renamed to "${res.user.username}".`,
      });
      await loadData(boardLevel);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to rename user.',
      });
    }
  };

  const handleRemoveBoardEntry = async (attemptId: number, username: string) => {
    try {
      await api.adminRemoveLeaderboardEntry(attemptId);
      setBanner({
        type: 'ok',
        text: `Removed leaderboard entry #${attemptId} (${username}).`,
      });
      await loadData(boardLevel);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to remove leaderboard entry.',
      });
    }
  };

  return (
    <OceanBackdrop overlayClassName="bg-[#03192B]/80">
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-col gap-6">
        <div className="flex items-center justify-between text-white">
          <button
            type="button"
            onClick={() => {
              oceanAudio.playClick();
              navigate('/expedition');
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-100 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Expedition map</span>
          </button>
        </div>

        <div className="text-white">
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8 text-[#FCE18D]" />
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Admin Moderation Dashboard
            </h1>
          </div>
          <p className="mt-1 text-sm text-cyan-100/80">
            Manage explorer accounts, revoke compromised tokens, moderate leaderboards, and inspect level telemetry.
          </p>
        </div>

        {banner && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-semibold flex items-center justify-between border ${
              banner.type === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                : 'bg-rose-50 text-rose-900 border-rose-300'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="p-1 hover:opacity-70"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Aggregate KPI Strip */}
        {stats && (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#FDFBF2] p-5 border border-cyan-200/70 shadow">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Registered Explorers
              </div>
              <div className="mt-1 font-mono-num text-3xl font-extrabold text-[#0A2540]">
                {stats.totalUsers}
              </div>
              <div className="mt-1 text-xs text-slate-600 tabular-nums">
                {stats.activeUsers} active accounts
              </div>
            </div>
            <div className="rounded-2xl bg-[#FDFBF2] p-5 border border-cyan-200/70 shadow">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Gems Awarded
              </div>
              <div className="mt-1 font-mono-num text-3xl font-extrabold text-[#0E7490]">
                {stats.totalGemsAwarded}
              </div>
              <div className="mt-1 text-xs text-slate-600">Across all 5 regions</div>
            </div>
            <div className="rounded-2xl bg-[#FDFBF2] p-5 border border-cyan-200/70 shadow">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Dives Attempted
              </div>
              <div className="mt-1 font-mono-num text-3xl font-extrabold text-[#0A2540]">
                {stats.levels.reduce((s, l) => s + l.total_attempts, 0)}
              </div>
              <div className="mt-1 text-xs text-slate-600">Server-validated attempts</div>
            </div>
          </section>
        )}

        {/* Per-Level Aggregate Statistics (FR-ADM-05) */}
        {stats && (
          <section className="rounded-3xl bg-[#FDFBF2] text-[#0C243B] border border-cyan-200/70 shadow-xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-100/80 border-b border-slate-200 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#0E7490]" />
              <h2 className="font-extrabold text-lg">Aggregate Level Statistics</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 bg-white">
                  <tr>
                    <th className="py-3 px-5">Level</th>
                    <th className="py-3 px-5 text-right">Attempts</th>
                    <th className="py-3 px-5 text-right">Passed</th>
                    <th className="py-3 px-5 text-right">Failed</th>
                    <th className="py-3 px-5 text-right">Pass Rate</th>
                    <th className="py-3 px-5 text-right">Avg Passed Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stats.levels.map((row) => {
                    const cfg = levels.find((l) => l.level === row.level);
                    return (
                      <tr key={row.level} className="bg-white">
                        <td className="py-3 px-5 font-bold">
                          L{row.level} · {cfg?.region}
                        </td>
                        <td className="py-3 px-5 text-right font-mono-num">{row.total_attempts}</td>
                        <td className="py-3 px-5 text-right font-mono-num text-emerald-700 font-bold">
                          {row.passed_attempts}
                        </td>
                        <td className="py-3 px-5 text-right font-mono-num text-rose-700">
                          {row.failed_attempts}
                        </td>
                        <td className="py-3 px-5 text-right font-mono-num font-bold">
                          {row.pass_rate}%
                        </td>
                        <td className="py-3 px-5 text-right font-mono-num text-[#0E7490] font-bold">
                          {row.average_passed_score}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Explorer Accounts Management (FR-ADM-02..04) */}
        <section className="rounded-3xl bg-[#FDFBF2] text-[#0C243B] border border-cyan-200/70 shadow-xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-100/80 border-b border-slate-200 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0E7490]" />
            <h2 className="font-extrabold text-lg">Explorer Accounts & Session Revocation</h2>
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-500">Loading explorer accounts...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 bg-white">
                  <tr>
                    <th className="py-3 px-5">Username</th>
                    <th className="py-3 px-5">Role</th>
                    <th className="py-3 px-5">Status</th>
                    <th className="py-3 px-5 text-center">Gems</th>
                    <th className="py-3 px-5">Best Scores (L1–L5)</th>
                    <th className="py-3 px-5 text-right">Moderation Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const isEditing = editingUserId === u.id;
                    return (
                      <tr key={u.id} className="bg-white hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-bold">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                className="h-8 w-36 px-2 rounded-lg border border-cyan-600 text-xs font-semibold"
                                aria-label="New username"
                              />
                              <button
                                type="button"
                                onClick={() => void handleRenameSubmit(u.id)}
                                className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center"
                                title="Save username"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUserId(null)}
                                className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center"
                                title="Cancel rename"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span>
                              {u.username}
                              {isSelf && (
                                <span className="ml-1.5 text-xs font-normal text-slate-500">
                                  (You)
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-5 capitalize">{u.role}</td>
                        <td className="py-3 px-5">
                          <span
                            className={`font-bold ${
                              u.is_active ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {u.is_active ? 'Active' : 'Disabled'}
                          </span>
                          <span className="ml-2 text-xs text-slate-400 font-mono-num">
                            v{u.token_version}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-center font-mono-num font-bold">
                          {u.gem_count} / 5
                        </td>
                        <td className="py-3 px-5 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                          {[1, 2, 3, 4, 5]
                            .map((lvl) => `L${lvl}:${u.best_scores[lvl] ?? '—'}`)
                            .join('  ')}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUserId(u.id);
                                setRenameValue(u.username);
                              }}
                              className="h-8 px-2.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1"
                              title="Rename username"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Rename</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleRevoke(u.id, u.username)}
                              className="h-8 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1"
                              title="Invalidate all active JWT sessions"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Revoke</span>
                            </button>

                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(u)}
                                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                                  u.is_active
                                    ? 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800'
                                    : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {u.is_active ? (
                                  <>
                                    <UserX className="w-3.5 h-3.5" />
                                    <span>Disable</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>Enable</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Leaderboard Moderation (FR-ADM-04) */}
        <section className="rounded-3xl bg-[#FDFBF2] text-[#0C243B] border border-cyan-200/70 shadow-xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-extrabold text-lg">Leaderboard Moderation</h2>
            <div className="flex items-center gap-1.5">
              {levels.map((lvl) => (
                <button
                  key={lvl.level}
                  type="button"
                  onClick={() => setBoardLevel(lvl.level)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    boardLevel === lvl.level
                      ? 'bg-[#073B5C] text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Level {lvl.level}
                </button>
              ))}
            </div>
          </div>

          {boardEntries.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No passed entries on Level {boardLevel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 bg-white">
                  <tr>
                    <th className="py-3 px-5">Rank</th>
                    <th className="py-3 px-5">Explorer</th>
                    <th className="py-3 px-5 text-right">Score</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {boardEntries.map((entry) => (
                    <tr key={entry.attemptId} className="bg-white">
                      <td className="py-3 px-5 font-mono-num font-bold">#{entry.rank}</td>
                      <td className="py-3 px-5 font-bold">{entry.username}</td>
                      <td className="py-3 px-5 text-right font-mono-num font-bold text-[#0E7490]">
                        {entry.score}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleRemoveBoardEntry(entry.attemptId, entry.username)}
                          className="h-8 px-3 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Entry</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </OceanBackdrop>
  );
}
