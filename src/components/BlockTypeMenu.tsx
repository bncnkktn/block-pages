import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Heading1,
  Heading2,
  Heading3,
  Type,
  MessageSquareText,
  Image as ImageIcon,
  CheckSquare,
  ChevronRightSquare,
} from 'lucide-react';
import type { BlockContent, BlockType } from '../types';

export interface BlockTypeOption {
  key: string;
  type: BlockType;
  label: string;
  description: string;
  keywords: string;
  defaultContent?: BlockContent;
  icon: React.ReactNode;
}

export const BLOCK_TYPE_OPTIONS: BlockTypeOption[] = [
  {
    key: 'h1',
    type: 'heading',
    label: 'Heading 1',
    description: 'หัวข้อขนาดใหญ่',
    keywords: 'h1 heading 1 หัวข้อ',
    defaultContent: { text: '', level: 1 },
    icon: <Heading1 className="w-4 h-4" />,
  },
  {
    key: 'h2',
    type: 'heading',
    label: 'Heading 2',
    description: 'หัวข้อขนาดกลาง',
    keywords: 'h2 heading 2 หัวข้อ',
    defaultContent: { text: '', level: 2 },
    icon: <Heading2 className="w-4 h-4" />,
  },
  {
    key: 'h3',
    type: 'heading',
    label: 'Heading 3',
    description: 'หัวข้อขนาดเล็ก',
    keywords: 'h3 heading 3 หัวข้อ',
    defaultContent: { text: '', level: 3 },
    icon: <Heading3 className="w-4 h-4" />,
  },
  {
    key: 'text',
    type: 'text',
    label: 'Text',
    description: 'ข้อความธรรมดา',
    keywords: 'text paragraph ข้อความ',
    defaultContent: { text: '' },
    icon: <Type className="w-4 h-4" />,
  },
  {
    key: 'post',
    type: 'post',
    label: 'Post',
    description: 'โพสต์พร้อมชื่อผู้เขียนและวันที่',
    keywords: 'post note โพสต์',
    defaultContent: { text: '' },
    icon: <MessageSquareText className="w-4 h-4" />,
  },
  {
    key: 'image',
    type: 'image',
    label: 'Image',
    description: 'อัปโหลดรูปภาพพร้อมแถบความคืบหน้า',
    keywords: 'image img photo รูป',
    defaultContent: { imageUrl: '', caption: '' },
    icon: <ImageIcon className="w-4 h-4" />,
  },
  {
    key: 'checklist',
    type: 'checklist',
    label: 'Checklist',
    description: 'รายการเช็กลิสต์ติ๊กถูกได้',
    keywords: 'checklist todo task เช็กลิสต์',
    defaultContent: { text: '', checked: false },
    icon: <CheckSquare className="w-4 h-4" />,
  },
  {
    key: 'toggle',
    type: 'toggle',
    label: 'Toggle',
    description: 'พับ/กางได้ ซ้อน Block ลูกสูงสุด 3 ชั้น',
    keywords: 'toggle collapse พับ',
    defaultContent: { text: '', isOpen: true },
    icon: <ChevronRightSquare className="w-4 h-4" />,
  },
];

interface BlockTypeMenuProps {
  filter?: string;
  allowToggle?: boolean;
  anchorEl?: HTMLElement | null;
  title?: string;
  onSelect: (option: BlockTypeOption) => void;
  onClose: () => void;
}

export const BlockTypeMenu: React.FC<BlockTypeMenuProps> = ({
  filter = '',
  allowToggle = true,
  anchorEl = null,
  title = 'เลือกชนิด Block',
  onSelect,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const q = filter.trim().toLowerCase();
  const options = BLOCK_TYPE_OPTIONS.filter((opt) => {
    if (!allowToggle && opt.type === 'toggle') return false;
    if (!q) return true;
    return (
      opt.label.toLowerCase().includes(q) ||
      opt.description.toLowerCase().includes(q) ||
      opt.keywords.toLowerCase().includes(q)
    );
  });

  // Compute floating position relative to viewport when anchorEl is provided
  useLayoutEffect(() => {
    if (!anchorEl) {
      setCoords(null);
      return;
    }

    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      // In jsdom tests rect is 0x0 -> fallback to inline rendering
      if (rect.width === 0 && rect.height === 0) {
        setCoords(null);
        return;
      }
      const menuHeight = 296;
      const menuWidth = 288;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight && rect.top > menuHeight
          ? Math.max(8, rect.top - menuHeight - 6)
          : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 6);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - menuWidth - 8);
      setCoords({ top, left });
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [anchorEl]);

  // Close when clicking outside or pressing Escape
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [anchorEl, onClose]);

  const content = (
    <div
      ref={menuRef}
      role="listbox"
      aria-label="เลือกชนิด Block"
      style={
        coords
          ? { position: 'fixed', top: coords.top, left: coords.left, zIndex: 9999 }
          : undefined
      }
      className={`${
        coords ? '' : 'z-50 mt-1'
      } w-72 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 max-h-72 overflow-y-auto`}
    >
      <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 uppercase flex items-center justify-between">
        <span>{title}</span>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          Esc
        </button>
      </div>
      {options.length === 0 ? (
        <div className="px-3 py-2 text-xs text-slate-400">ไม่พบชนิด Block ที่ตรงกัน</div>
      ) : (
        options.map((opt) => (
          <button
            key={opt.key}
            type="button"
            role="option"
            onClick={() => onSelect(opt)}
            className="w-full px-3 py-2 text-left hover:bg-neutral-100 flex items-center gap-2.5 transition cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              {opt.icon}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800">{opt.label}</div>
              <div className="text-[11px] text-slate-500 truncate">{opt.description}</div>
            </div>
          </button>
        ))
      )}
    </div>
  );

  if (coords && typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};
