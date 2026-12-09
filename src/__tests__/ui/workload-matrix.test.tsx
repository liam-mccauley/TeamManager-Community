import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import CapacityBarMeter from '../../components/dashboard/CapacityBarMeter';
import CapacityProgressRing from '../../components/dashboard/CapacityProgressRing';

describe('Workload Capacity Matrix', () => {
  describe('CapacityBarMeter', () => {
    it('renders segmented horizontal bar meter with committed, recurring, and free hours', () => {
      render(
        <CapacityBarMeter
          committedHours={20}
          recurringHours={12}
          totalAvailableHours={40}
        />
      );

      // Verify legend text
      expect(screen.getByText(/20h committed/i)).toBeInTheDocument();
      expect(screen.getByText(/12h recurring/i)).toBeInTheDocument();
      expect(screen.getByText(/8h free/i)).toBeInTheDocument();

      // Verify progressbar accessibility
      const meter = screen.getByRole('progressbar');
      expect(meter).toBeInTheDocument();
      expect(meter).toHaveAttribute('aria-valuenow', '80');
    });

    it('calculates utilisation percentage correctly and renders status pill (Active, Busy, Overloaded)', () => {
      // 1. Active (under 70%)
      const { rerender } = render(
        <CapacityBarMeter committedHours={15} recurringHours={5} totalAvailableHours={40} />
      );
      expect(screen.getByText('Active')).toBeInTheDocument();
      expect(screen.getByText('50%')).toBeInTheDocument();

      // 2. Busy (71% - 95%)
      rerender(
        <CapacityBarMeter committedHours={25} recurringHours={8} totalAvailableHours={40} />
      );
      expect(screen.getByText('Busy')).toBeInTheDocument();
      expect(screen.getByText('83%')).toBeInTheDocument();

      // 3. Overloaded (> 95%)
      rerender(
        <CapacityBarMeter committedHours={35} recurringHours={10} totalAvailableHours={40} />
      );
      expect(screen.getByText('Overloaded')).toBeInTheDocument();
      expect(screen.getByText('113%')).toBeInTheDocument();
    });
  });

  describe('CapacityProgressRing', () => {
    it('displays circular progress ring with percentage value and accessible role', () => {
      render(
        <CapacityProgressRing
          percentage={75}
          label="Remaining Capacity"
          subtitle="30h / 40h free"
        />
      );

      const progress = screen.getByRole('progressbar');
      expect(progress).toBeInTheDocument();
      expect(progress).toHaveAttribute('aria-valuenow', '75');
      expect(screen.getByText('75%')).toBeInTheDocument();
      expect(screen.getByText('Remaining Capacity')).toBeInTheDocument();
      expect(screen.getByText('30h / 40h free')).toBeInTheDocument();
    });
  });
});
