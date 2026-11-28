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
    deleteCategoryEntry
  };

  root.NewCookiesHelpers = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
