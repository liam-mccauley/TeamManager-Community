import React from 'react';
import {
  Users,
  Warehouse,
  Truck,
  Boxes,
  Cpu,
  Factory,
  Wrench,
  Shield,
  Target,
  Rocket,
  Gauge,
  Briefcase,
  ClipboardList,
  Flame,
  Zap,
  Anchor,
  Activity,
  Scale,
  Layers,
  Sparkles,
  Award,
  Package,
  FileCheck,
  HardHat,
  BadgeCheck,
  Crosshair,
  Settings,
  Clock,
  Compass,
  BookOpen,
  LucideIcon,
} from 'lucide-react';

/* =========================================================================
 * 1. USER AVATAR LIBRARY (Diverse Skin Tones, Personas & Styles)
 * ========================================================================= */

export interface AvatarPreset {
  id: string; // e.g. 'avatar:marcus'
  render: (sizeClassName?: string) => React.ReactNode;
}

// Helper SVG Builder for high quality vector character personas
interface PersonaSvgOptions {
  id: string;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  bgGradientStart: string;
  bgGradientEnd: string;
  hairStyle: 'afro' | 'short-fade' | 'straight-part' | 'curls' | 'ponytail' | 'headscarf' | 'beanie' | 'hard-hat' | 'bald';
  hasGlasses?: boolean;
  hasFacialHair?: boolean;
  accessories?: 'none' | 'headphones' | 'badge' | 'mask';
}

function buildPersonaSvg(opts: PersonaSvgOptions, sizeClass: string = 'w-full h-full'): React.ReactNode {
  const gradId = `grad-${opts.id.replace(/[^a-zA-Z0-9]/g, '-')}`;

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={sizeClass}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={opts.bgGradientStart} />
          <stop offset="100%" stopColor={opts.bgGradientEnd} />
        </linearGradient>
      </defs>

      {/* Background circle */}
      <circle cx="50" cy="50" r="50" fill={`url(#${gradId})`} />
      <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />

      {/* Torso / Clothes */}
      <path
        d="M20 98 C20 74 35 68 50 68 C65 68 80 74 80 98 Z"
        fill={opts.shirtColor}
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.5"
      />

      {/* Neck */}
      <path d="M42 58 L58 58 L58 72 L42 72 Z" fill={opts.skinColor} />
      <path d="M42 66 C46 70 54 70 58 66 Z" fill="rgba(0,0,0,0.12)" />

      {/* Head / Face */}
      <ellipse cx="50" cy="46" rx="20" ry="24" fill={opts.skinColor} />

      {/* Ears */}
      <circle cx="29" cy="46" r="4.5" fill={opts.skinColor} />
      <circle cx="71" cy="46" r="4.5" fill={opts.skinColor} />

      {/* Eyes & Eyebrows */}
      <circle cx="42" cy="44" r="2.5" fill="#1E293B" />
      <circle cx="58" cy="44" r="2.5" fill="#1E293B" />
      <circle cx="43" cy="43" r="0.8" fill="#FFFFFF" />
      <circle cx="59" cy="43" r="0.8" fill="#FFFFFF" />
      <path d="M38 38 Q42 36 46 38" stroke="#1E293B" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M54 38 Q58 36 62 38" stroke="#1E293B" strokeWidth="1.5" strokeLinecap="round" />

      {/* Nose */}
      <path d="M49 45 Q50 51 52 50" stroke="rgba(0,0,0,0.25)" strokeWidth="1.6" strokeLinecap="round" fill="none" />

      {/* Smile / Mouth */}
      <path d="M44 56 Q50 61 56 56" stroke="rgba(0,0,0,0.4)" strokeWidth="1.8" strokeLinecap="round" fill="none" />

      {/* Facial Hair */}
      {opts.hasFacialHair && (
        <path d="M43 59 Q50 64 57 59 Q55 68 50 69 Q45 68 43 59 Z" fill={opts.hairColor} opacity="0.8" />
      )}

      {/* Glasses */}
      {opts.hasGlasses && (
        <g stroke="#1E293B" strokeWidth="1.8" fill="rgba(255,255,255,0.2)">
          <rect x="34" y="39" width="14" height="11" rx="3" />
          <rect x="52" y="39" width="14" height="11" rx="3" />
          <path d="M48 44 L52 44" />
          <path d="M34 43 L29 42" />
          <path d="M66 43 L71 42" />
        </g>
      )}

      {/* Hair Styles */}
      {opts.hairStyle === 'afro' && (
        <path
          d="M27 42 C20 35 22 20 34 18 C42 15 58 15 66 18 C78 20 80 35 73 42 C78 40 78 30 74 24 C68 14 32 14 26 24 C22 30 22 40 27 42 Z"
          fill={opts.hairColor}
        />
      )}

      {opts.hairStyle === 'short-fade' && (
        <path
          d="M30 42 C30 28 40 22 50 22 C60 22 70 28 70 42 C67 33 60 29 50 29 C40 29 33 33 30 42 Z"
          fill={opts.hairColor}
        />
      )}

      {opts.hairStyle === 'straight-part' && (
        <path
          d="M28 45 C28 26 38 20 50 20 C62 20 72 26 72 45 C68 31 56 27 46 27 C36 27 30 33 28 45 Z"
          fill={opts.hairColor}
        />
      )}

      {opts.hairStyle === 'curls' && (
        <g fill={opts.hairColor}>
          <circle cx="34" cy="27" r="7" />
          <circle cx="44" cy="23" r="7.5" />
          <circle cx="56" cy="23" r="7.5" />
          <circle cx="66" cy="27" r="7" />
          <circle cx="28" cy="35" r="6" />
          <circle cx="72" cy="35" r="6" />
        </g>
      )}

      {opts.hairStyle === 'ponytail' && (
        <g fill={opts.hairColor}>
          <path d="M28 42 C28 26 38 22 50 22 C62 22 72 26 72 42 C68 31 58 28 50 28 C42 28 32 31 28 42 Z" />
          <path d="M68 28 C78 32 82 48 76 58 C72 56 70 42 68 28 Z" />
        </g>
      )}

      {opts.hairStyle === 'headscarf' && (
        <g>
          <path
            d="M26 48 C24 25 36 18 50 18 C64 18 76 25 74 48 C74 65 68 76 50 76 C32 76 26 65 26 48 Z"
            fill={opts.hairColor}
          />
          {/* Face cutout inside scarf */}
          <ellipse cx="50" cy="46" rx="16" ry="20" fill={opts.skinColor} />
          {/* Eyes & mouth over cut-out */}
          <circle cx="43" cy="44" r="2.2" fill="#1E293B" />
          <circle cx="57" cy="44" r="2.2" fill="#1E293B" />
          <path d="M46 54 Q50 58 54 54" stroke="rgba(0,0,0,0.4)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </g>
      )}

      {opts.hairStyle === 'beanie' && (
        <path
          d="M28 40 C28 22 36 16 50 16 C64 16 72 22 72 40 L28 40 Z"
          fill={opts.hairColor}
        />
      )}

      {opts.hairStyle === 'hard-hat' && (
        <g>
          <path d="M25 38 C26 22 36 15 50 15 C64 15 74 22 75 38 Z" fill="#F59E0B" />
          <rect x="22" y="37" width="56" height="5" rx="2.5" fill="#D97706" />
          <path d="M47 15 L53 15 L53 25 L47 25 Z" fill="#FBBF24" opacity="0.6" />
        </g>
      )}

      {/* Accessories */}
      {opts.accessories === 'headphones' && (
        <g stroke="#38BDF8" strokeWidth="3" fill="none">
          <path d="M26 46 C25 24 75 24 74 46" />
          <rect x="23" y="40" width="6" height="12" rx="3" fill="#0284C7" stroke="none" />
          <rect x="71" y="40" width="6" height="12" rx="3" fill="#0284C7" stroke="none" />
        </g>
      )}
    </svg>
  );
}

export const USER_AVATARS: AvatarPreset[] = [
  {
    id: 'avatar:marcus',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'marcus',
          skinColor: '#4A2E18',
          hairColor: '#1A120B',
          shirtColor: '#3B82F6',
          bgGradientStart: '#FEF3C7',
          bgGradientEnd: '#FDE68A',
          hairStyle: 'short-fade',
          hasFacialHair: true,
        },
        cls
      ),
  },
  {
    id: 'avatar:aaliyah',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'aaliyah',
          skinColor: '#5C381E',
          hairColor: '#1A1008',
          shirtColor: '#EC4899',
          bgGradientStart: '#CCFBF1',
          bgGradientEnd: '#99F6E4',
          hairStyle: 'afro',
        },
        cls
      ),
  },
  {
    id: 'avatar:tariq',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'tariq',
          skinColor: '#3D2513',
          hairColor: '#170E07',
          shirtColor: '#059669',
          bgGradientStart: '#E0F2FE',
          bgGradientEnd: '#BAE6FD',
          hairStyle: 'short-fade',
          hasGlasses: true,
        },
        cls
      ),
  },
  {
    id: 'avatar:devon',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'devon',
          skinColor: '#7A4B29',
          hairColor: '#27170D',
          shirtColor: '#7C3AED',
          bgGradientStart: '#FEF9C3',
          bgGradientEnd: '#FEF08A',
          hairStyle: 'curls',
        },
        cls
      ),
  },
  {
    id: 'avatar:priya',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'priya',
          skinColor: '#8D5B36',
          hairColor: '#1E140C',
          shirtColor: '#DC2626',
          bgGradientStart: '#EDE9FE',
          bgGradientEnd: '#DDD6FE',
          hairStyle: 'ponytail',
        },
        cls
      ),
  },
  {
    id: 'avatar:mateo',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'mateo',
          skinColor: '#A56837',
          hairColor: '#2B1A0F',
          shirtColor: '#2563EB',
          bgGradientStart: '#DCFCE7',
          bgGradientEnd: '#BBF7D0',
          hairStyle: 'straight-part',
          hasFacialHair: true,
        },
        cls
      ),
  },
  {
    id: 'avatar:fatima',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'fatima',
          skinColor: '#B87D4B',
          hairColor: '#0F766E',
          shirtColor: '#EA580C',
          bgGradientStart: '#F3E8FF',
          bgGradientEnd: '#E9D5FF',
          hairStyle: 'headscarf',
        },
        cls
      ),
  },
  {
    id: 'avatar:chen',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'chen',
          skinColor: '#ECC195',
          hairColor: '#1E293B',
          shirtColor: '#4F46E5',
          bgGradientStart: '#CCFBF1',
          bgGradientEnd: '#99F6E4',
          hairStyle: 'straight-part',
        },
        cls
      ),
  },
  {
    id: 'avatar:sofia',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'sofia',
          skinColor: '#F3D0B5',
          hairColor: '#854D0E',
          shirtColor: '#059669',
          bgGradientStart: '#E0F2FE',
          bgGradientEnd: '#BAE6FD',
          hairStyle: 'ponytail',
        },
        cls
      ),
  },
  {
    id: 'avatar:liam',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'liam',
          skinColor: '#FCE2CB',
          hairColor: '#334155',
          shirtColor: '#D97706',
          bgGradientStart: '#EDE9FE',
          bgGradientEnd: '#DDD6FE',
          hairStyle: 'short-fade',
          hasGlasses: true,
        },
        cls
      ),
  },
  {
    id: 'avatar:anya',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'anya',
          skinColor: '#F8D7BE',
          hairColor: '#C2410C',
          shirtColor: '#7C3AED',
          bgGradientStart: '#CCFBF1',
          bgGradientEnd: '#99F6E4',
          hairStyle: 'curls',
        },
        cls
      ),
  },
  {
    id: 'avatar:kai',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'kai',
          skinColor: '#E0A87A',
          hairColor: '#0F172A',
          shirtColor: '#EA580C',
          bgGradientStart: '#E0F2FE',
          bgGradientEnd: '#BAE6FD',
          hairStyle: 'straight-part',
          accessories: 'headphones',
        },
        cls
      ),
  },
  {
    id: 'avatar:builder-tan',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'builder-tan',
          skinColor: '#B87D4B',
          hairColor: '#1E293B',
          shirtColor: '#2563EB',
          bgGradientStart: '#EDE9FE',
          bgGradientEnd: '#DDD6FE',
          hairStyle: 'hard-hat',
        },
        cls
      ),
  },
  {
    id: 'avatar:builder-fair',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'builder-fair',
          skinColor: '#FCE2CB',
          hairColor: '#451A03',
          shirtColor: '#059669',
          bgGradientStart: '#E0F2FE',
          bgGradientEnd: '#BAE6FD',
          hairStyle: 'hard-hat',
        },
        cls
      ),
  },
  {
    id: 'avatar:tech-beanie',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'tech-beanie',
          skinColor: '#5C381E',
          hairColor: '#0284C7',
          shirtColor: '#475569',
          bgGradientStart: '#FEF3C7',
          bgGradientEnd: '#FDE68A',
          hairStyle: 'beanie',
          hasGlasses: true,
        },
        cls
      ),
  },
  {
    id: 'avatar:medic',
    render: (cls) =>
      buildPersonaSvg(
        {
          id: 'medic',
          skinColor: '#A56837',
          hairColor: '#1E293B',
          shirtColor: '#0D9488',
          bgGradientStart: '#EDE9FE',
          bgGradientEnd: '#DDD6FE',
          hairStyle: 'straight-part',
        },
        cls
      ),
  },
  {
    id: 'avatar:robot',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-bot)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-bot" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </linearGradient>
        </defs>
        {/* Antenna */}
        <line x1="50" y1="20" x2="50" y2="28" stroke="#0284C7" strokeWidth="3" />
        <circle cx="50" cy="18" r="4" fill="#0284C7" />
        {/* Head */}
        <rect x="26" y="28" width="48" height="38" rx="8" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
        {/* Eye visor */}
        <rect x="34" y="38" width="32" height="14" rx="4" fill="#0F172A" />
        <circle cx="43" cy="45" r="3.5" fill="#38BDF8" />
        <circle cx="57" cy="45" r="3.5" fill="#38BDF8" />
        {/* Smile */}
        <path d="M42 58 Q50 63 58 58" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
        {/* Body */}
        <path d="M26 84 C26 72 38 68 50 68 C62 68 74 72 74 84 Z" fill="#64748B" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: 'avatar:astronaut',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-astro)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-astro" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#312E81" />
            <stop offset="100%" stopColor="#1E1B4B" />
          </linearGradient>
          <linearGradient id="visor-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        {/* Cosmic stars */}
        <circle cx="20" cy="24" r="1.2" fill="#FFFFFF" opacity="0.8" />
        <circle cx="82" cy="22" r="1.5" fill="#FFFFFF" opacity="0.8" />
        <circle cx="78" cy="76" r="1.2" fill="#FFFFFF" opacity="0.7" />
        {/* Helmet */}
        <circle cx="50" cy="46" r="26" fill="#FFFFFF" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" />
        {/* Visor */}
        <ellipse cx="50" cy="46" rx="19" ry="15" fill="url(#visor-grad)" />
        <path d="M40 37 Q52 35 56 42" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round" />
        {/* Suit */}
        <path d="M20 96 C20 74 35 70 50 70 C65 70 80 74 80 96 Z" fill="#F8FAFC" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: 'avatar:spark',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-spark)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-spark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#312E81" />
            <stop offset="100%" stopColor="#1E1B4B" />
          </linearGradient>
        </defs>
        <path
          d="M50 18 L58 38 L78 40 L62 54 L66 74 L50 63 L34 74 L38 54 L22 40 L42 38 Z"
          fill="#FDE047"
          stroke="#F59E0B"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="48" r="6" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'avatar:fox',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-fox)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-fox" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </linearGradient>
        </defs>
        <polygon points="26,42 16,16 42,26" fill="#EA580C" />
        <polygon points="26,38 20,20 38,26" fill="#FDBA74" />
        <polygon points="74,42 84,16 58,26" fill="#EA580C" />
        <polygon points="74,38 80,20 62,26" fill="#FDBA74" />
        <ellipse cx="50" cy="52" rx="28" ry="24" fill="#EA580C" />
        <path d="M24 50 C24 68 36 76 50 78 C64 76 76 68 76 50 C68 46 60 50 50 58 C40 50 32 46 24 50 Z" fill="#FFFBEB" />
        <circle cx="36" cy="48" r="3.2" fill="#1E293B" />
        <circle cx="37.5" cy="46.5" r="1.2" fill="#FFFFFF" />
        <circle cx="64" cy="48" r="3.2" fill="#1E293B" />
        <circle cx="65.5" cy="46.5" r="1.2" fill="#FFFFFF" />
        <ellipse cx="50" cy="62" rx="4" ry="2.8" fill="#1E293B" />
        <circle cx="28" cy="58" r="4.5" fill="#FCA5A5" opacity="0.7" />
        <circle cx="72" cy="58" r="4.5" fill="#FCA5A5" opacity="0.7" />
      </svg>
    ),
  },
  {
    id: 'avatar:panda',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-panda)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-panda" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ECFDF5" />
            <stop offset="100%" stopColor="#A7F3D0" />
          </linearGradient>
        </defs>
        <circle cx="26" cy="28" r="11" fill="#1E293B" />
        <circle cx="74" cy="28" r="11" fill="#1E293B" />
        <ellipse cx="50" cy="54" rx="30" ry="26" fill="#FFFFFF" />
        <ellipse cx="36" cy="50" rx="8" ry="10" transform="rotate(-15 36 50)" fill="#1E293B" />
        <ellipse cx="64" cy="50" rx="8" ry="10" transform="rotate(15 64 50)" fill="#1E293B" />
        <circle cx="36" cy="49" r="2.8" fill="#FFFFFF" />
        <circle cx="37" cy="49" r="1.5" fill="#1E293B" />
        <circle cx="64" cy="49" r="2.8" fill="#FFFFFF" />
        <circle cx="65" cy="49" r="1.5" fill="#1E293B" />
        <ellipse cx="50" cy="62" rx="4.5" ry="3.2" fill="#1E293B" />
        <path d="M46 67 Q50 71 54 67" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
        <circle cx="24" cy="58" r="5" fill="#FBCFE8" opacity="0.6" />
        <circle cx="76" cy="58" r="5" fill="#FBCFE8" opacity="0.6" />
      </svg>
    ),
  },
  {
    id: 'avatar:cat',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-cat)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-cat" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF1F2" />
            <stop offset="100%" stopColor="#FECDD3" />
          </linearGradient>
        </defs>
        <polygon points="24,40 18,18 40,28" fill="#334155" />
        <polygon points="25,36 21,22 36,28" fill="#FDA4AF" />
        <polygon points="76,40 82,18 60,28" fill="#334155" />
        <polygon points="75,36 79,22 64,28" fill="#FDA4AF" />
        <ellipse cx="50" cy="54" rx="29" ry="25" fill="#334155" />
        <ellipse cx="50" cy="62" rx="16" ry="12" fill="#FFFFFF" />
        <ellipse cx="36" cy="48" rx="4" ry="5.5" fill="#10B981" />
        <circle cx="37" cy="46" r="2" fill="#FFFFFF" />
        <circle cx="36" cy="48" r="2.2" fill="#064E3B" />
        <ellipse cx="64" cy="48" rx="4" ry="5.5" fill="#10B981" />
        <circle cx="65" cy="46" r="2" fill="#FFFFFF" />
        <circle cx="64" cy="48" r="2.2" fill="#064E3B" />
        <polygon points="46,59 54,59 50,64" fill="#F43F5E" />
        <line x1="18" y1="58" x2="30" y2="60" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="18" y1="64" x2="30" y2="63" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="82" y1="58" x2="70" y2="60" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="82" y1="64" x2="70" y2="63" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="28" cy="55" r="4.5" fill="#FB7185" opacity="0.4" />
        <circle cx="72" cy="55" r="4.5" fill="#FB7185" opacity="0.4" />
      </svg>
    ),
  },
  {
    id: 'avatar:dog',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-dog)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-dog" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#EEF2FF" />
            <stop offset="100%" stopColor="#C7D2FE" />
          </linearGradient>
        </defs>
        <ellipse cx="22" cy="45" rx="8" ry="18" transform="rotate(20 22 45)" fill="#B45309" />
        <ellipse cx="78" cy="45" rx="8" ry="18" transform="rotate(-20 78 45)" fill="#B45309" />
        <ellipse cx="50" cy="50" rx="28" ry="24" fill="#FDE68A" />
        <ellipse cx="50" cy="62" rx="14" ry="11" fill="#FFFFFF" />
        <circle cx="36" cy="44" r="3.5" fill="#1E293B" />
        <circle cx="37.5" cy="42.5" r="1.3" fill="#FFFFFF" />
        <circle cx="64" cy="44" r="3.5" fill="#1E293B" />
        <circle cx="65.5" cy="42.5" r="1.3" fill="#FFFFFF" />
        <ellipse cx="50" cy="58" rx="5" ry="3.8" fill="#451A03" />
        <path d="M46 64 Q50 68 54 64" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
        <path d="M48 66 C48 73 52 73 52 66 Z" fill="#FB7185" />
      </svg>
    ),
  },
  {
    id: 'avatar:bear',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-bear)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-bear" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>
        </defs>
        <circle cx="27" cy="29" r="11" fill="#92400E" />
        <circle cx="27" cy="29" r="6" fill="#FDE68A" />
        <circle cx="73" cy="29" r="11" fill="#92400E" />
        <circle cx="73" cy="29" r="6" fill="#FDE68A" />
        <ellipse cx="50" cy="54" rx="29" ry="26" fill="#92400E" />
        <ellipse cx="50" cy="62" rx="15" ry="12" fill="#FDE68A" />
        <circle cx="36" cy="47" r="3.2" fill="#1E293B" />
        <circle cx="37" cy="45.5" r="1.2" fill="#FFFFFF" />
        <circle cx="64" cy="47" r="3.2" fill="#1E293B" />
        <circle cx="65" cy="45.5" r="1.2" fill="#FFFFFF" />
        <ellipse cx="50" cy="58" rx="5" ry="3.5" fill="#451A03" />
        <path d="M46 66 Q50 70 54 66" stroke="#451A03" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'avatar:bunny',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-bunny)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-bunny" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F3E8FF" />
            <stop offset="100%" stopColor="#DDD6FE" />
          </linearGradient>
        </defs>
        <ellipse cx="36" cy="26" rx="8" ry="20" transform="rotate(-8 36 26)" fill="#FFFFFF" />
        <ellipse cx="36" cy="26" rx="4.5" ry="14" transform="rotate(-8 36 26)" fill="#F472B6" />
        <ellipse cx="64" cy="26" rx="8" ry="20" transform="rotate(8 64 26)" fill="#FFFFFF" />
        <ellipse cx="64" cy="26" rx="4.5" ry="14" transform="rotate(8 64 26)" fill="#F472B6" />
        <ellipse cx="50" cy="58" rx="28" ry="24" fill="#FFFFFF" />
        <ellipse cx="36" cy="52" rx="3.5" ry="4.5" fill="#4C1D95" />
        <circle cx="37.5" cy="50.5" r="1.5" fill="#FFFFFF" />
        <ellipse cx="64" cy="52" rx="3.5" ry="4.5" fill="#4C1D95" />
        <circle cx="65.5" cy="50.5" r="1.5" fill="#FFFFFF" />
        <polygon points="47,62 53,62 50,65" fill="#EC4899" />
        <path d="M47 67 Q50 70 53 67" stroke="#701A75" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="27" cy="62" r="5" fill="#FBCFE8" opacity="0.8" />
        <circle cx="73" cy="62" r="5" fill="#FBCFE8" opacity="0.8" />
      </svg>
    ),
  },
  {
    id: 'avatar:penguin',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-penguin)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-penguin" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#67E8F9" />
          </linearGradient>
        </defs>
        <ellipse cx="50" cy="52" rx="28" ry="26" fill="#0F172A" />
        <path d="M50 44 C42 36 28 40 28 54 C28 66 38 74 50 74 C62 74 72 66 72 54 C72 40 58 36 50 44 Z" fill="#FFFFFF" />
        <circle cx="38" cy="48" r="3.2" fill="#0F172A" />
        <circle cx="39" cy="46.5" r="1.2" fill="#FFFFFF" />
        <circle cx="62" cy="48" r="3.2" fill="#0F172A" />
        <circle cx="63" cy="46.5" r="1.2" fill="#FFFFFF" />
        <polygon points="44,56 56,56 50,64" fill="#F59E0B" />
        <circle cx="30" cy="57" r="4.5" fill="#FDA4AF" opacity="0.8" />
        <circle cx="70" cy="57" r="4.5" fill="#FDA4AF" opacity="0.8" />
      </svg>
    ),
  },
  {
    id: 'avatar:koala',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-koala)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-koala" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ECFDF5" />
            <stop offset="100%" stopColor="#A7F3D0" />
          </linearGradient>
        </defs>
        <circle cx="23" cy="33" r="15" fill="#94A3B8" />
        <circle cx="23" cy="33" r="9" fill="#F1F5F9" />
        <circle cx="77" cy="33" r="15" fill="#94A3B8" />
        <circle cx="77" cy="33" r="9" fill="#F1F5F9" />
        <ellipse cx="50" cy="54" rx="28" ry="25" fill="#94A3B8" />
        <circle cx="35" cy="47" r="3.2" fill="#0F172A" />
        <circle cx="36" cy="45.5" r="1.2" fill="#FFFFFF" />
        <circle cx="65" cy="47" r="3.2" fill="#0F172A" />
        <circle cx="66" cy="45.5" r="1.2" fill="#FFFFFF" />
        <ellipse cx="50" cy="59" rx="7" ry="10" fill="#334155" />
        <ellipse cx="48" cy="56" rx="2" ry="3" fill="#64748B" opacity="0.6" />
        <circle cx="28" cy="56" r="4.5" fill="#FBCFE8" opacity="0.7" />
        <circle cx="72" cy="56" r="4.5" fill="#FBCFE8" opacity="0.7" />
      </svg>
    ),
  },
  {
    id: 'avatar:owl',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-owl)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-owl" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#EDE9FE" />
            <stop offset="100%" stopColor="#C4B5FD" />
          </linearGradient>
        </defs>
        <polygon points="30,34 22,18 40,24" fill="#4338CA" />
        <polygon points="70,34 78,18 60,24" fill="#4338CA" />
        <ellipse cx="50" cy="54" rx="28" ry="26" fill="#475569" />
        <ellipse cx="50" cy="62" rx="18" ry="14" fill="#F1F5F9" />
        <circle cx="37" cy="46" r="10" fill="#FFFFFF" />
        <circle cx="37" cy="46" r="6" fill="#F59E0B" />
        <circle cx="37" cy="46" r="3" fill="#1E1B4B" />
        <circle cx="38" cy="44.5" r="1" fill="#FFFFFF" />
        <circle cx="63" cy="46" r="10" fill="#FFFFFF" />
        <circle cx="63" cy="46" r="6" fill="#F59E0B" />
        <circle cx="63" cy="46" r="3" fill="#1E1B4B" />
        <circle cx="64" cy="44.5" r="1" fill="#FFFFFF" />
        <polygon points="47,52 53,52 50,60" fill="#D97706" />
      </svg>
    ),
  },
  {
    id: 'avatar:lion',
    render: (cls) => (
      <svg viewBox="0 0 100 100" fill="none" className={cls || 'w-full h-full'}>
        <circle cx="50" cy="50" r="50" fill="url(#grad-lion)" />
        <circle cx="50" cy="50" r="49" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <defs>
          <linearGradient id="grad-lion" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#CCFBF1" />
            <stop offset="100%" stopColor="#5EEAD4" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="52" r="33" fill="#B45309" />
        <circle cx="28" cy="30" r="9" fill="#B45309" />
        <circle cx="72" cy="30" r="9" fill="#B45309" />
        <circle cx="28" cy="30" r="5" fill="#FDE68A" />
        <circle cx="72" cy="30" r="5" fill="#FDE68A" />
        <ellipse cx="50" cy="54" rx="24" ry="21" fill="#FBBF24" />
        <ellipse cx="50" cy="62" rx="11" ry="8" fill="#FEF3C7" />
        <circle cx="39" cy="48" r="3" fill="#1E293B" />
        <circle cx="40" cy="46.5" r="1.1" fill="#FFFFFF" />
        <circle cx="61" cy="48" r="3" fill="#1E293B" />
        <circle cx="62" cy="46.5" r="1.1" fill="#FFFFFF" />
        <polygon points="46,59 54,59 50,63" fill="#92400E" />
        <path d="M46 65 Q50 68 54 65" stroke="#92400E" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ),
  },
];

export const USER_AVATARS_MAP = new Map<string, AvatarPreset>(
  USER_AVATARS.map((av) => [av.id, av])
);

/* =========================================================================
 * 2. TEAM ICON LIBRARY
 * ========================================================================= */

export interface TeamIconPreset {
  id: string; // e.g. 'users'
  label: string;
  category: 'Operations & Facilities' | 'Logistics & Fleet' | 'Tech & Systems' | 'Strategy & Leadership';
  icon: LucideIcon;
}

export const TEAM_ICONS: TeamIconPreset[] = [
  // Operations & Facilities
  { id: 'warehouse', label: 'Warehouse & Storage', category: 'Operations & Facilities', icon: Warehouse },
  { id: 'factory', label: 'Plant & Manufacturing', category: 'Operations & Facilities', icon: Factory },
  { id: 'boxes', label: 'Packaging & Inventory', category: 'Operations & Facilities', icon: Boxes },
  { id: 'wrench', label: 'Maintenance & Facilities', category: 'Operations & Facilities', icon: Wrench },
  { id: 'gauge', label: 'Operations & Dispatch', category: 'Operations & Facilities', icon: Gauge },

  // Logistics & Fleet
  { id: 'truck', label: 'Logistics & Fleet', category: 'Logistics & Fleet', icon: Truck },
  { id: 'anchor', label: 'Freight & Heavy Haul', category: 'Logistics & Fleet', icon: Anchor },
  { id: 'compass', label: 'Yard & Route Logistics', category: 'Logistics & Fleet', icon: Compass },
  { id: 'clock', label: 'Time-Critical Transit', category: 'Logistics & Fleet', icon: Clock },

  // Tech & Systems
  { id: 'cpu', label: 'Systems & Technology', category: 'Tech & Systems', icon: Cpu },
  { id: 'zap', label: 'Electrical & Power', category: 'Tech & Systems', icon: Zap },
  { id: 'flame', label: 'Hot Works & Thermal', category: 'Tech & Systems', icon: Flame },
  { id: 'layers', label: 'Assemblies & Multi-Track', category: 'Tech & Systems', icon: Layers },

  // Strategy & Leadership
  { id: 'users', label: 'General Team & Crew', category: 'Strategy & Leadership', icon: Users },
  { id: 'shield', label: 'Safety & Compliance', category: 'Strategy & Leadership', icon: Shield },
  { id: 'target', label: 'Performance & Delivery', category: 'Strategy & Leadership', icon: Target },
  { id: 'rocket', label: 'Rapid Projects', category: 'Strategy & Leadership', icon: Rocket },
  { id: 'briefcase', label: 'Management & Accounts', category: 'Strategy & Leadership', icon: Briefcase },
  { id: 'clipboard-list', label: 'Audits & Quality', category: 'Strategy & Leadership', icon: ClipboardList },
  { id: 'sparkles', label: 'Excellence & Specialist', category: 'Strategy & Leadership', icon: Sparkles },
];

export const TEAM_ICONS_MAP = new Map<string, TeamIconPreset>(
  TEAM_ICONS.map((ti) => [ti.id, ti])
);

export function getTeamIconComponent(id?: string | null): LucideIcon {
  if (!id) return Users;
  return TEAM_ICONS_MAP.get(id)?.icon || Users;
}

/* =========================================================================
 * 3. SKILL ICON LIBRARY
 * ========================================================================= */

export interface SkillIconPreset {
  id: string; // e.g. 'award'
  label: string;
  category: 'Certifications & Safety' | 'Trades & Operations' | 'Technical & Quality';
  icon: LucideIcon;
}

export const SKILL_ICONS: SkillIconPreset[] = [
  // Certifications & Safety
  { id: 'award', label: 'Qualification / Diploma', category: 'Certifications & Safety', icon: Award },
  { id: 'badge-check', label: 'Verified Licence', category: 'Certifications & Safety', icon: BadgeCheck },
  { id: 'shield', label: 'Health & Safety Certified', category: 'Certifications & Safety', icon: Shield },
  { id: 'hard-hat', label: 'Site Safety Certified', category: 'Certifications & Safety', icon: HardHat },
  { id: 'activity', label: 'First Aid / Ergonomics', category: 'Certifications & Safety', icon: Activity },

  // Trades & Operations
  { id: 'wrench', label: 'Mechanical & Tooling', category: 'Trades & Operations', icon: Wrench },
  { id: 'package', label: 'Forklift & MHE Trained', category: 'Trades & Operations', icon: Package },
  { id: 'truck', label: 'HGV / Fleet Licence', category: 'Trades & Operations', icon: Truck },
  { id: 'flame', label: 'Welding & Hot Works', category: 'Trades & Operations', icon: Flame },
  { id: 'zap', label: 'Electrical & High Voltage', category: 'Trades & Operations', icon: Zap },
  { id: 'crosshair', label: 'Precision Assembly', category: 'Trades & Operations', icon: Crosshair },

  // Technical & Quality
  { id: 'cpu', label: 'Software / Automation', category: 'Technical & Quality', icon: Cpu },
  { id: 'scale', label: 'Quality Control / Metrology', category: 'Technical & Quality', icon: Scale },
  { id: 'file-check', label: 'Compliance & Documentation', category: 'Technical & Quality', icon: FileCheck },
  { id: 'settings', label: 'Calibration & Tuning', category: 'Technical & Quality', icon: Settings },
  { id: 'book-open', label: 'Trainer / Instructor', category: 'Technical & Quality', icon: BookOpen },
  { id: 'sparkles', label: 'Specialist Craft', category: 'Technical & Quality', icon: Sparkles },
];

export const SKILL_ICONS_MAP = new Map<string, SkillIconPreset>(
  SKILL_ICONS.map((si) => [si.id, si])
);

export function getSkillIconComponent(id?: string | null): LucideIcon {
  if (!id) return Award;
  return SKILL_ICONS_MAP.get(id)?.icon || Award;
}
