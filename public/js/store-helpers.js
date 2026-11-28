(function (root) {
  'use strict';

  const VALID_STATUSES = ['available', 'unavailable', 'soon'];

  function normalizeItemStatus(item) {
    if (item && typeof item === 'object') {
      if (VALID_STATUSES.includes(item.status)) {
        return item.status;
      }
      if (item.available === false) {
        return 'unavailable';
      }
    }
    return 'available';
  }

  function getStatusMeta(status) {
    const normalized = VALID_STATUSES.includes(status) ? status : 'available';
    if (normalized === 'unavailable') {
      return {
        value: 'unavailable',
        label: 'غير متاح الآن',
        badgeClass: 'bg-red-600/95 text-white border border-red-300/60',
        selectClass: 'bg-red-50 text-red-700 border-red-300'
      };
    }
    if (normalized === 'soon') {
      return {
        value: 'soon',
        label: 'قريباً',
        badgeClass: 'bg-amber-500 text-white border border-amber-200/70',
        selectClass: 'bg-amber-50 text-amber-800 border-amber-300'
      };
    }
    return {
      value: 'available',
      label: 'متاح',
      badgeClass: 'bg-emerald-600 text-white border border-emerald-300/60',
      selectClass: 'bg-green-100 text-green-800 border-green-300'
    };
  }

  function clampHour(value, fallback, allow24) {
    const num = Number(value);
    const max = allow24 ? 24 : 23;
    if (!Number.isFinite(num)) return fallback;
    const rounded = Math.round(num);
    if (rounded < 0 || rounded > max) return fallback;
    return rounded;
  }

  function formatHourShortAr(hour) {
    const h = Number(hour);
    if (h === 24 || h === 0) return '12 م';
    if (h === 12) return '12 ظ';
    if (h < 12) return h + ' ص';
    return (h - 12) + ' م';
  }

  function formatHourLongAr(hour) {
    const h = Number(hour);
    if (h === 24 || h === 0) return '12 منتصف الليل';
    if (h === 12) return '12 ظهراً';
    if (h < 12) return h + ' صباحاً';
    return (h - 12) + ' مساءً';
  }

  function isStoreOpenAt(currentHour, openHour, closeHour) {
    const now = ((Math.floor(Number(currentHour) || 0) % 24) + 24) % 24;
    const open = clampHour(openHour, 9, false);
    const close = clampHour(closeHour, 24, true);

    if (open === close || (open === 0 && close === 24)) {
      return true;
    }
    if (close === 24) {
      return now >= open;
    }
    if (close > open) {
      return now >= open && now < close;
    }
    // Overnight schedule (e.g. open 9 AM, close 2 AM)
    return now >= open || now < close;
  }

  function getStoreHoursLabels(openHour, closeHour) {
    const open = clampHour(openHour, 9, false);
    const close = clampHour(closeHour, 24, true);

    if (open === close || (open === 0 && close === 24)) {
      return {
        openHour: open,
        closeHour: close,
        shortRange: '24 ساعة',
        longRange: 'مفتوح يومياً على مدار 24 ساعة',
        openLabel: '24 ساعة'
      };
    }

    const openShort = formatHourShortAr(open);
    const closeShort = formatHourShortAr(close);
    const openLong = formatHourLongAr(open);
    const closeLong = formatHourLongAr(close);

    return {
      openHour: open,
      closeHour: close,
      shortRange: openShort + ' – ' + closeShort,
      longRange: 'يومياً من ' + openLong + ' حتى ' + closeLong,
      openLabel: openShort
    };
  }

  function reorderCategories(categories, index, direction) {
    const list = Array.isArray(categories) ? categories.slice() : [];
    const target = index + direction;
    if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
      return list;
    }
    const tmp = list[index];
    list[index] = list[target];
    list[target] = tmp;
    return list;
  }

  function createCategoryEntry(categories, payload, fallbackImage) {
    const list = Array.isArray(categories) ? categories.slice() : [];
    const name = String(payload && payload.name || '').trim();
    if (!name) {
      return { ok: false, error: 'يرجى إدخال اسم القسم', categories: list };
    }
    const duplicate = list.some((c) => c.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) {
      return { ok: false, error: 'يوجد قسم بنفس الاسم بالفعل', categories: list };
    }
    const baseSlug = 'cat_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const subtitle = String(payload && payload.subtitle || '').trim() || ('تشكيلة مميزة من ' + name);
    const image = String(payload && payload.image || '').trim() || fallbackImage || '';

    const entry = {
      id: baseSlug,
      name,
      subtitle,
      image
    };
    list.push(entry);
    return { ok: true, category: entry, categories: list };
  }

  function deleteCategoryEntry(categories, catId) {
    const list = Array.isArray(categories) ? categories.slice() : [];
    if (list.length <= 1) {
      return { ok: false, error: 'لا يمكن حذف آخر قسم متبقٍ في المنيو', categories: list };
    }
    const exists = list.some((c) => c.id === catId);
    if (!exists) {
      return { ok: false, error: 'القسم غير موجود', categories: list };
    }
    return {
      ok: true,
      categories: list.filter((c) => c.id !== catId)
    };
  }

  function normalizeCakeNameForRank(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[×*xX]/g, 'x')
      .replace(/\s+/g, ' ');
  }

  function getCakeDisplayRank(name) {
    const n = normalizeCakeNameForRank(name);
    if (!n) return 999;
    if (/(?:^|\s|مقاس\s*)20(?:\s*سم|$|\s)/.test(n) && !/x/.test(n)) return 0;
    if (/(?:^|\s|مقاس\s*)22(?:\s*سم|$|\s)/.test(n) && !/x/.test(n)) return 1;
    if (/مدور[ةه]?\s*وسط/.test(n)) return 2;
    if (/مدور[ةه]?\s*كبير[ةه]?/.test(n)) return 3;
    if (/قلب\s*وسط/.test(n)) return 4;
    if (/قلب\s*كبير[ةه]?/.test(n)) return 5;
    if (/فادج/.test(n)) return 6;
    if (/25\s*x\s*25/.test(n)) return 7;
    if (/30\s*x\s*30/.test(n)) return 8;
    if (/(?:30\s*x\s*40|40\s*x\s*30)/.test(n)) return 9;
    if (/40\s*x\s*40/.test(n)) return 10;
    if (/(?:40\s*x\s*60|60\s*x\s*40)/.test(n)) return 11;
    return 999;
  }

  function extractNumericItemOrder(id) {
    const match = String(id || '').match(/(\d+)$/);
    return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
  }

  function hasExplicitSortOrder(item) {
    return item && item.sortOrder !== undefined && item.sortOrder !== null && item.sortOrder !== '' && Number.isFinite(Number(item.sortOrder));
  }

  function sortMenuItemsDefault(items, categories) {
    const list = Array.isArray(items) ? items : [];
    const catOrder = new Map((Array.isArray(categories) ? categories : []).map((c, idx) => [c.id, idx]));
    return list
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const ai = catOrder.has(a.item.category) ? catOrder.get(a.item.category) : 999;
        const bi = catOrder.has(b.item.category) ? catOrder.get(b.item.category) : 999;
        if (ai !== bi) return ai - bi;

        const aHas = hasExplicitSortOrder(a.item);
        const bHas = hasExplicitSortOrder(b.item);
        if (aHas && bHas) {
          const diff = Number(a.item.sortOrder) - Number(b.item.sortOrder);
          if (diff !== 0) return diff;
        } else if (aHas !== bHas) {
          return aHas ? -1 : 1;
        }

        if (a.item.category === 'cakes' && b.item.category === 'cakes') {
          const ar = getCakeDisplayRank(a.item.name);
          const br = getCakeDisplayRank(b.item.name);
          if (ar !== br) return ar - br;
        }
        const an = extractNumericItemOrder(a.item.id);
        const bn = extractNumericItemOrder(b.item.id);
        if (an !== bn) return an - bn;
        return a.idx - b.idx;
      })
      .map((entry) => entry.item);
  }

  function reorderItemInCategory(items, categories, itemId, direction) {
    const list = Array.isArray(items) ? items.slice() : [];
    const target = list.find((i) => i && i.id === itemId);
    if (!target) {
      return { ok: false, items: list };
    }
    const catId = target.category;
    const catItems = sortMenuItemsDefault(
      list.filter((i) => i && i.category === catId),
      categories
    );
    const idx = catItems.findIndex((i) => i.id === itemId);
    const newIdx = idx + Number(direction || 0);
    if (idx < 0 || newIdx < 0 || newIdx >= catItems.length) {
      return { ok: false, items: list };
    }
    const swapped = catItems.slice();
    const tmp = swapped[idx];
    swapped[idx] = swapped[newIdx];
    swapped[newIdx] = tmp;

    const orderById = new Map(swapped.map((item, pos) => [item.id, pos]));
    const updated = list.map((item) =>
      orderById.has(item.id) ? { ...item, sortOrder: orderById.get(item.id) } : item
    );
    return {
      ok: true,
      items: sortMenuItemsDefault(updated, categories),
      movedItem: { ...tmp, sortOrder: newIdx },
      newPosition: newIdx + 1,
      totalInCategory: swapped.length
    };
  }

  function moveItemToPositionInCategory(items, categories, itemId, targetPosition1Based) {
    const list = Array.isArray(items) ? items.slice() : [];
    const target = list.find((i) => i && i.id === itemId);
    if (!target) {
      return { ok: false, items: list };
    }
    const catId = target.category;
    const catItems = sortMenuItemsDefault(
      list.filter((i) => i && i.category === catId),
      categories
    );
    const idx = catItems.findIndex((i) => i.id === itemId);
    if (idx < 0) {
      return { ok: false, items: list };
    }
    const parsed = Math.round(Number(targetPosition1Based));
    if (!Number.isFinite(parsed)) {
      return { ok: false, items: list };
    }
    const clampedIdx = Math.max(0, Math.min(catItems.length - 1, parsed - 1));
    if (clampedIdx === idx) {
      return { ok: false, items: list };
    }
    const reordered = catItems.slice();
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(clampedIdx, 0, moved);

    const orderById = new Map(reordered.map((item, pos) => [item.id, pos]));
    const updated = list.map((item) =>
      orderById.has(item.id) ? { ...item, sortOrder: orderById.get(item.id) } : item
    );
    return {
      ok: true,
      items: sortMenuItemsDefault(updated, categories),
      movedItem: { ...moved, sortOrder: clampedIdx },
      newPosition: clampedIdx + 1,
      totalInCategory: reordered.length
    };
  }

  function normalizeRedHearts(text) {
    return String(text || '').replace(/\u2764(?!\uFE0F)/g, '\u2764\uFE0F');
  }

  function splitHeartEmojiSegments(text) {
    const raw = String(text || '');
    if (!raw) return [];
    const parts = raw.split(/(\u2764\uFE0F?(?!\u200D)|\u2665\uFE0F?(?!\u200D))/g);
    const segments = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      if (/^(?:\u2764|\u2665)\uFE0F?$/.test(part)) {
        segments.push({ type: 'red-heart', value: '\u2764\uFE0F' });
      } else {
        segments.push({ type: 'text', value: part });
      }
    }
    return segments;
  }

  const api = {
    VALID_STATUSES,
    normalizeItemStatus,
    getStatusMeta,
    clampHour,
    formatHourShortAr,
    formatHourLongAr,
    isStoreOpenAt,
    getStoreHoursLabels,
    reorderCategories,
    createCategoryEntry,
    deleteCategoryEntry,
    getCakeDisplayRank,
    extractNumericItemOrder,
    sortMenuItemsDefault,
    reorderItemInCategory,
    moveItemToPositionInCategory,
    normalizeRedHearts,
    splitHeartEmojiSegments
  };

  root.NewCookiesHelpers = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

