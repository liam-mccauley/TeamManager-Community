import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import WhatsNewSection from '@/components/dashboard/WhatsNewSection';
import { WhatsNewConfig } from '@/lib/whats-new';

describe('WhatsNewSection', () => {
  let store: Record<string, string> = {};
  const localStorageMock = {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value.toString();
    }),
    clear: vi.fn(() => {
      store = {};
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
  };

  beforeEach(() => {
    store = {};
    localStorageMock.getItem.mockImplementation((key: string) => store[key] || null);
    Object.defineProperty(window, 'localStorage', {
      value: localStorageMock,
      writable: true,
    });
    vi.clearAllMocks();
  });

  it('renders the changelog by default when not previously dismissed', () => {
    render(<WhatsNewSection />);

    expect(screen.getByTestId('whats-new-section')).toBeInTheDocument();
    expect(screen.getByText(/What's new in TeamManager/i)).toBeInTheDocument();
    expect(screen.getByText(/Human-Friendly Durations/i)).toBeInTheDocument();
    expect(screen.getByText(/Day-of-Week Workload Filtering/i)).toBeInTheDocument();
    expect(screen.getByText(/Rollover Task Time Preservation/i)).toBeInTheDocument();
  });

  it('dismisses the section when the X button is clicked and stores in localStorage', () => {
    render(<WhatsNewSection />);

    const closeBtn = screen.getByTestId('whats-new-close-btn');
    fireEvent.click(closeBtn);

    // Section should no longer show the full changelog body
    expect(screen.queryByTestId('whats-new-section')).not.toBeInTheDocument();
    expect(localStorageMock.setItem).toHaveBeenCalledWith(
      'tm_whats_new_dismissed_version',
      expect.any(String)
    );

    // Reopen button should be visible
    expect(screen.getByTestId('whats-new-reopen-btn')).toBeInTheDocument();
  });

  it('stays closed if the current version was previously dismissed in localStorage', () => {
    localStorageMock.getItem.mockReturnValue('v1.4');

    render(<WhatsNewSection />);

    // Should NOT show the expanded section
    expect(screen.queryByTestId('whats-new-section')).not.toBeInTheDocument();

    // Reopen button should be present
    const reopenBtn = screen.getByTestId('whats-new-reopen-btn');
    expect(reopenBtn).toBeInTheDocument();

    // Clicking reopen shows the changelog again
    fireEvent.click(reopenBtn);
    expect(screen.getByTestId('whats-new-section')).toBeInTheDocument();
  });

  it('shows badge types correctly (New, Improvement, Fix)', () => {
    render(<WhatsNewSection />);

    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getAllByText('Improvement').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Fix')).toBeInTheDocument();
  });

  it('renders custom config passed from database with exact format', () => {
    const customConfig: WhatsNewConfig = {
      version: 'v2.1',
      date: 'November 2026',
      isEnabled: true,
      items: [
        {
          id: '1',
          type: 'improvement',
          title: 'Speed Boost',
          description: 'Pages load twice as fast',
        },
        {
          id: '2',
          type: 'fix',
          title: 'Resolved Sync Error',
          description: 'Calendar sync now accurate',
        },
        {
          id: '3',
          type: 'feature',
          title: 'Dark Mode Theme',
          description: 'New high contrast dark theme',
        },
        {
          id: '4',
          type: 'improvement',
          title: 'Refined Typography',
          description: 'Cleaner font sizes and spacing',
        },
      ],
    };

    render(<WhatsNewSection config={customConfig} />);

    expect(screen.getByText('v2.1')).toBeInTheDocument();
    expect(screen.getByText(/November 2026/i)).toBeInTheDocument();
    expect(screen.getByText('Speed Boost')).toBeInTheDocument();
    expect(screen.getByText('Pages load twice as fast')).toBeInTheDocument();
    expect(screen.getByText('Resolved Sync Error')).toBeInTheDocument();
    expect(screen.getByText('Dark Mode Theme')).toBeInTheDocument();
    expect(screen.getByText('Refined Typography')).toBeInTheDocument();

    // Verify badges match the exact order: Improvement, Fix, New, Improvement
    const badges = screen.getAllByTestId('whats-new-badge');
    expect(badges).toHaveLength(4);
    expect(badges[0]).toHaveTextContent('Improvement');
    expect(badges[1]).toHaveTextContent('Fix');
    expect(badges[2]).toHaveTextContent('New');
    expect(badges[3]).toHaveTextContent('Improvement');
  });

  it('renders nothing when config.isEnabled is false', () => {
    const disabledConfig: WhatsNewConfig = {
      version: 'v1.4',
      date: 'October 2026',
      isEnabled: false,
      items: [
        {
          id: '1',
          type: 'improvement',
          title: 'Hidden Update',
          description: 'Should not show',
        },
      ],
    };

    const { container } = render(<WhatsNewSection config={disabledConfig} />);
    expect(container.firstChild).toBeNull();
  });

  it('re-opens automatically when config.version changes even if older version was dismissed', () => {
    // User had dismissed v1.4
    store['tm_whats_new_dismissed_version'] = 'v1.4';

    const newVersionConfig: WhatsNewConfig = {
      version: 'v1.5',
      date: 'December 2026',
      isEnabled: true,
      items: [
        {
          id: '1',
          type: 'feature',
          title: 'Brand New Release',
          description: 'New features shipped',
        },
      ],
    };

    render(<WhatsNewSection config={newVersionConfig} />);

    // Should be open because v1.5 !== v1.4
    expect(screen.getByTestId('whats-new-section')).toBeInTheDocument();
    expect(screen.getByText('v1.5')).toBeInTheDocument();
    expect(screen.getByText('Brand New Release')).toBeInTheDocument();
  });
});
