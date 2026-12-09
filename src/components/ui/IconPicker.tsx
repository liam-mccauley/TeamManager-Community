'use client';

import React, { useState } from 'react';
import { LucideIcon, Search, Check } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';

export interface IconOption {
  id: string;
  label: string;
  category: string;
  icon: LucideIcon;
}

interface IconPickerProps {
  value: string;
  onChange: (id: string) => void;
  options: IconOption[];
  label?: string;
  modalTitle?: string;
  className?: string;
  colorScheme?: 'indigo' | 'emerald' | 'amber' | 'slate';
}

export default function IconPicker({
  value,
  onChange,
  options,
  label = 'Select Icon',
  modalTitle = 'Choose an Icon',
  className = '',
  colorScheme = 'indigo',
}: IconPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const selectedOption = options.find((opt) => opt.id === value) || options[0];
  const SelectedIcon = selectedOption ? selectedOption.icon : options[0]?.icon;

  const categories = Array.from(new Set(options.map((opt) => opt.category)));

  const filteredOptions = options.filter((opt) => {
    const matchesSearch =
      opt.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      opt.id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = activeCategory === 'all' || opt.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const getActiveBorder = (isSelected: boolean) => {
    if (!isSelected) {
      return 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700';
    }
    switch (colorScheme) {
      case 'emerald':
        return 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/30';
      case 'amber':
        return 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500/30';
      case 'slate':
        return 'border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white ring-2 ring-slate-400/30';
      default:
        return 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-2 ring-indigo-500/30';
    }
  };

  const getAccentBg = () => {
    switch (colorScheme) {
      case 'emerald':
        return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'amber':
        return 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      default:
        return 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
    }
  };

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
          {label}
        </label>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 transition-colors text-left group cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`p-1.5 rounded-lg border ${getAccentBg()} shrink-0`}>
            {SelectedIcon && <SelectedIcon className="h-4 w-4" />}
          </div>
          <div className="truncate">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {selectedOption?.label || value || 'Select an icon'}
            </div>
            <div className="text-xxs text-slate-400 truncate">
              {selectedOption?.category || 'Icon'}
            </div>
          </div>
        </div>
        <span className="text-xxs font-semibold text-indigo-600 dark:text-indigo-400 group-hover:underline shrink-0">
          Change
        </span>
      </button>

      {/* Modal Picker */}
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={modalTitle}>
        <div className="space-y-4">
          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search icons by name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Category Pills */}
          <div className="flex flex-wrap gap-1.5 pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-2.5 py-1 text-xxs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All ({options.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1 text-xxs font-semibold rounded-lg transition-colors cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Grid of Icons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredOptions.length === 0 ? (
              <div className="col-span-full py-8 text-center text-xs text-slate-400">
                No icons found matching your search.
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const IconComponent = opt.icon;
                const isSelected = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange(opt.id);
                      setIsOpen(false);
                    }}
                    className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all cursor-pointer ${getActiveBorder(
                      isSelected
                    )}`}
                  >
                    <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                      <IconComponent className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate leading-tight">
                        {opt.label}
                      </div>
                      <div className="text-xxs text-slate-400 truncate mt-0.5">
                        {opt.category}
                      </div>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Close Action */}
          <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setIsOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
