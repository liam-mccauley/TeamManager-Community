'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { api } from '@/lib/api';
import { formatDuration } from '@/lib/duration';
import { Clock, Coffee, AlertCircle, CheckCircle2 } from 'lucide-react';

export interface ShiftEditorUser {
  id: string;
  name: string;
  shiftStart?: string | null;
  shiftEnd?: string | null;
  hoursPerWeek?: number | null;
  lunchMinutes?: number | null;
}

export interface ShiftEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: ShiftEditorUser | null;
  onSuccess?: (updated: {
    shiftStart: string;
    shiftEnd: string;
    hoursPerWeek: number;
    lunchMinutes: number;
  }) => void | Promise<void>;
}

export default function ShiftEditorModal({
  isOpen,
  onClose,
  user,
  onSuccess,
}: ShiftEditorModalProps) {
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [hoursPerWeek, setHoursPerWeek] = useState<number | string>(40);
  const [lunchMinutes, setLunchMinutes] = useState<number | string>(60);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setShiftStart(user.shiftStart || '09:00');
      setShiftEnd(user.shiftEnd || '17:00');
      setHoursPerWeek(user.hoursPerWeek ?? 40);
      setLunchMinutes(user.lunchMinutes ?? 60);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [user, isOpen]);

  // Real-time calculation and validation
  const shiftMetrics = useMemo(() => {
    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timeRegex.test(shiftStart) || !timeRegex.test(shiftEnd)) {
      return {
        isValid: false,
        error: 'Please enter valid 24-hour times (HH:MM).',
        grossHours: 0,
        netDailyHours: 0,
        weeklyBreakHours: 0,
      };
    }

    const [startH, startM] = shiftStart.split(':').map(Number);
    const [endH, endM] = shiftEnd.split(':').map(Number);
    const startTotal = startH * 60 + startM;
    const endTotal = endH * 60 + endM;

    if (endTotal <= startTotal) {
      return {
        isValid: false,
        error: 'Shift end time must be after shift start time.',
        grossHours: 0,
        netDailyHours: 0,
        weeklyBreakHours: 0,
      };
    }

    const grossMinutes = endTotal - startTotal;
    const lunch = Number(lunchMinutes) || 0;

    if (lunch < 0) {
      return {
        isValid: false,
        error: 'Lunch break minutes cannot be negative.',
        grossHours: grossMinutes / 60,
        netDailyHours: grossMinutes / 60,
        weeklyBreakHours: 0,
      };
    }

    if (lunch >= grossMinutes) {
      return {
        isValid: false,
        error: 'Lunch break cannot meet or exceed the total shift duration.',
        grossHours: grossMinutes / 60,
        netDailyHours: 0,
        weeklyBreakHours: (lunch * 5) / 60,
      };
    }

    const hpw = Number(hoursPerWeek);
    if (isNaN(hpw) || hpw < 1 || hpw > 168) {
      return {
        isValid: false,
        error: 'Hours per week must be between 1 and 168.',
        grossHours: grossMinutes / 60,
        netDailyHours: (grossMinutes - lunch) / 60,
        weeklyBreakHours: (lunch * 5) / 60,
      };
    }

    const netDailyMinutes = grossMinutes - lunch;
    return {
      isValid: true,
      error: null,
      grossHours: grossMinutes / 60,
      netDailyHours: netDailyMinutes / 60,
      weeklyBreakHours: (lunch * 5) / 60,
    };
  }, [shiftStart, shiftEnd, lunchMinutes, hoursPerWeek]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!shiftMetrics.isValid) {
      setErrorMsg(shiftMetrics.error);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = {
      shiftStart,
      shiftEnd,
      hoursPerWeek: Number(hoursPerWeek),
      lunchMinutes: Number(lunchMinutes),
    };

    try {
      await api.patch(`/api/users/${user.id}`, payload);
      setSuccessMsg('Shift schedule updated successfully.');
      if (onSuccess) {
        await onSuccess(payload);
      }
      setTimeout(() => {
        onClose();
        setSuccessMsg(null);
      }, 700);
    } catch (err: any) {
      console.error('Failed to update shift:', err);
      setErrorMsg(err.message || 'Failed to update shift schedule.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !user) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit Shift: ${user.name}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 animate-in fade-in duration-150">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 animate-in fade-in duration-150">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Shift Start"
            type="time"
            value={shiftStart}
            onChange={(e) => setShiftStart(e.target.value)}
            required
            aria-label="Shift Start"
          />
          <Input
            label="Shift End"
            type="time"
            value={shiftEnd}
            onChange={(e) => setShiftEnd(e.target.value)}
            required
            aria-label="Shift End"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Contract Hours / Week"
            type="number"
            min={1}
            max={168}
            step={0.5}
            value={hoursPerWeek}
            onChange={(e) => setHoursPerWeek(e.target.value)}
            required
            aria-label="Contract Hours / Week"
          />
          <Input
            label="Lunch Break (Minutes)"
            type="number"
            min={0}
            max={180}
            step={5}
            value={lunchMinutes}
            onChange={(e) => setLunchMinutes(e.target.value)}
            required
            aria-label="Lunch Break (Minutes)"
          />
        </div>

        {/* Dynamic Capacity & Break Breakdown Card */}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-indigo-500" />
              Gross Shift Length:
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {shiftMetrics.grossHours > 0 ? `${formatDuration(shiftMetrics.grossHours)} / day` : '—'}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <Coffee className="h-3.5 w-3.5 text-amber-500" />
              Lunch Break Deduction:
            </span>
            <span className="font-bold text-amber-600 dark:text-amber-400">
              {Number(lunchMinutes) > 0
                ? `${lunchMinutes}m / day • ${formatDuration(shiftMetrics.weeklyBreakHours)} / week`
                : 'No break'}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Net Daily Task Capacity:
            </span>
            <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
              {shiftMetrics.netDailyHours > 0 ? `${formatDuration(shiftMetrics.netDailyHours)} / day` : '—'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSaving}
            disabled={!shiftMetrics.isValid}
          >
            Save Shift
          </Button>
        </div>
      </form>
    </Modal>
  );
}
