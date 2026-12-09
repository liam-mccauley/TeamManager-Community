import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Avatar from '@/components/ui/Avatar';
import TeamIcon from '@/components/ui/TeamIcon';
import SkillIcon from '@/components/ui/SkillIcon';
import IconPicker from '@/components/ui/IconPicker';
import SkillsMultiSelect from '@/components/ui/SkillsMultiSelect';
import {
  USER_AVATARS,
  USER_AVATARS_MAP,
  TEAM_ICONS,
  SKILL_ICONS,
  getTeamIconComponent,
  getSkillIconComponent,
} from '@/lib/avatar-and-icon-library';

describe('Avatar and Icon Library & Controls', () => {
  describe('User Avatar Library & Presets', () => {
    it('provides a curated set of vector SVG avatar presets without names, descriptions, or categories', () => {
      expect(USER_AVATARS.length).toBeGreaterThanOrEqual(18);

      USER_AVATARS.forEach((av) => {
        expect(av.id).toMatch(/^avatar:/);
        expect(typeof av.render).toBe('function');
        expect((av as any).name).toBeUndefined();
        expect((av as any).category).toBeUndefined();
        expect((av as any).skinToneDescription).toBeUndefined();
      });
    });

    it('renders vector SVG when Avatar src begins with avatar:', () => {
      const preset = USER_AVATARS[0];
      const { container } = render(<Avatar name="Marcus Miller" src={preset.id} size="lg" />);

      // Should render SVG rather than plain initials or <img>
      const svg = container.querySelector('svg');
      expect(svg).toBeInTheDocument();
      expect(screen.queryByText('MM')).not.toBeInTheDocument();
    });

    it('falls back to initials when avatar src is undefined or invalid', () => {
      render(<Avatar name="Elena Rostova" size="md" />);
      expect(screen.getByText('ER')).toBeInTheDocument();
    });
  });

  describe('Team Icon Library & TeamIcon Component', () => {
    it('provides categorized team icons and resolves fallbacks safely', () => {
      expect(TEAM_ICONS.length).toBeGreaterThanOrEqual(15);
      const warehouseComp = getTeamIconComponent('warehouse');
      expect(warehouseComp).toBeDefined();

      const fallbackComp = getTeamIconComponent('unknown-id');
      expect(fallbackComp).toBeDefined();
    });

    it('renders TeamIcon with proper styling and title tooltip', () => {
      const { container } = render(<TeamIcon icon="truck" size="sm" title="Logistics Fleet" />);
      expect(container.querySelector('span[title="Logistics Fleet"]')).toBeInTheDocument();
      expect(container.querySelector('svg')).toBeInTheDocument();
    });
  });

  describe('Skill Icon Library & SkillIcon Component', () => {
    it('renders SkillIcon badge with hover tooltip description', () => {
      render(
        <SkillIcon
          icon="hard-hat"
          name="Site Safety"
          description="Level 3 site certificate"
          size="sm"
          showBadge
        />
      );

      const badge = screen.getByTitle('Site Safety • Level 3 site certificate');
      expect(badge).toBeInTheDocument();
      expect(badge.querySelector('svg')).toBeInTheDocument();
    });

    it('safely falls back to Award icon for unknown skill icon ids', () => {
      const comp = getSkillIconComponent('non-existent');
      expect(comp).toBeDefined();
    });
  });

  describe('IconPicker Modal Component', () => {
    it('opens modal, filters icons by search, and triggers onChange callback', () => {
      const handleChange = vi.fn();
      render(
        <IconPicker
          value="award"
          onChange={handleChange}
          options={SKILL_ICONS}
          label="Choose Skill Badge"
          modalTitle="Select Skill Icon"
        />
      );

      expect(screen.getByText('Choose Skill Badge')).toBeInTheDocument();

      // Open modal
      fireEvent.click(screen.getByText(/Change/i));
      expect(screen.getByText('Select Skill Icon')).toBeInTheDocument();

      // Filter icons
      const searchInput = screen.getByPlaceholderText(/Search icons by name/i);
      fireEvent.change(searchInput, { target: { value: 'Welding' } });

      const weldingBtn = screen.getByText('Welding & Hot Works');
      expect(weldingBtn).toBeInTheDocument();

      fireEvent.click(weldingBtn);
      expect(handleChange).toHaveBeenCalledWith('flame');
    });
  });

  describe('SkillsMultiSelect Component', () => {
    const mockSkills = [
      { id: 'sk-1', name: 'Forklift Operator', description: 'Counterbalance certified', icon: 'package' },
      { id: 'sk-2', name: 'First Aid Responder', description: 'Emergency responder', icon: 'activity' },
      { id: 'sk-3', name: 'High Voltage', description: 'Certified electrician', icon: 'zap' },
    ];

    it('renders placeholder when no skills selected and allows toggling in popover', () => {
      const handleChange = vi.fn();
      render(
        <SkillsMultiSelect
          label="Required Qualifications"
          skills={mockSkills}
          selectedSkillIds={[]}
          onChange={handleChange}
          placeholder="Choose qualifications..."
        />
      );

      expect(screen.getByText('Choose qualifications...')).toBeInTheDocument();

      // Click trigger to open portal
      fireEvent.click(screen.getByText('Choose qualifications...'));

      expect(screen.getByPlaceholderText(/Filter qualifications/i)).toBeInTheDocument();
      expect(screen.getByText('Forklift Operator')).toBeInTheDocument();
      expect(screen.getByText('First Aid Responder')).toBeInTheDocument();

      // Toggle first skill
      fireEvent.click(screen.getByText('Forklift Operator'));
      expect(handleChange).toHaveBeenCalledWith(['sk-1']);
    });

    it('renders removable pills for selected skills and allows quick removal', () => {
      const handleChange = vi.fn();
      render(
        <SkillsMultiSelect
          label="Required Qualifications"
          skills={mockSkills}
          selectedSkillIds={['sk-1', 'sk-2']}
          onChange={handleChange}
        />
      );

      expect(screen.getByText('Forklift Operator')).toBeInTheDocument();
      expect(screen.getByText('First Aid Responder')).toBeInTheDocument();

      // Remove sk-1 via pill remove button
      const removeBtn = screen.getByTitle('Remove Forklift Operator');
      fireEvent.click(removeBtn);
      expect(handleChange).toHaveBeenCalledWith(['sk-2']);
    });
  });
});
