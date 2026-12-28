/* ============================================================================
 * EGD DRAFTING STUDIO — CLOUDINARY UNSIGNED UPLOAD & MEDIA HELPER (v4.7.0)
 * - Replaces Firebase Storage uploads with Cloudinary Unsigned Uploads
 * - Zero Firebase Storage SDK calls; 100% backward compatible with legacy URLs
 *   (firebasestorage.googleapis.com, Google Drive, GitHub Releases, YouTube)
 * - Browser Cache API helper (egd-media-cache-v1) for zero-bandwidth repeat views
 * ============================================================================ */
(function initEgdCloudinaryV470(globalObj) {
  'use strict';

  var CLOUDINARY_CLOUD_NAME = 'hvbi7mc1';
  var CLOUDINARY_UPLOAD_PRESET = 'Engineering Graphics and Design';
  var CLOUDINARY_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/' + CLOUDINARY_CLOUD_NAME + '/auto/upload';
  var MEDIA_CACHE_NAME = 'egd-media-cache-v1';

  function getItemFileUrl(item) {
    if (!item || typeof item !== 'object') return '';
    var direct = String(item.fileUrl || '').trim();
    if (direct) return direct;
    var att = String(item.attachmentUrl || '').trim();
    if (att) return att;
    var data = String(item.attachmentDataUrl || '').trim();
    if (data && (/^https?:\/\//i.test(data) || /^data:/i.test(data))) return data;
    return '';
  }

  function getItemThumbnailUrl(item) {
    if (!item || typeof item !== 'object') return '';
    var thumb = String(item.thumbnailUrl || '').trim();
    if (thumb) return thumb;
    var fileUrl = getItemFileUrl(item);
    var info = classifyMediaUrl(fileUrl, item.category);
    if (info.isImage) return fileUrl;
    if (info.isYoutube && info.videoId) {
      return 'https://img.youtube.com/vi/' + info.videoId + '/hqdefault.jpg';
    }
    return '';
  }

  function inferFileProvider(url) {
    var clean = String(url || '').trim();
    if (!clean) return '';
    var lower = clean.toLowerCase();
    if (lower.indexOf('data:') === 0) return 'data_url';
    if (lower.indexOf('res.cloudinary.com') !== -1) return 'cloudinary';
    if (lower.indexOf('firebasestorage.googleapis.com') !== -1 || lower.indexOf('storage.googleapis.com') !== -1) {
      return 'firebase_storage';
    }
    if (lower.indexOf('youtube.com') !== -1 || lower.indexOf('youtu.be') !== -1 || lower.indexOf('youtube-nocookie.com') !== -1) {
      return 'youtube';
    }
    if (lower.indexOf('drive.google.com') !== -1 || lower.indexOf('docs.google.com') !== -1) {
      return 'google_drive';
    }
    if (lower.indexOf('github.com') !== -1 || lower.indexOf('githubusercontent.com') !== -1) {
      return 'github_releases';
    }
    if (/^https?:\/\//i.test(clean)) return 'external_url';
    return '';
  }

  function getMediaProviderBadge(url, explicitProvider) {
    var provider = String(explicitProvider || inferFileProvider(url) || '').toLowerCase();
    if (provider === 'cloudinary') return 'Cloudinary';
    if (provider === 'firebase_storage') return 'Legacy Firebase Storage';
    if (provider === 'youtube') return 'YouTube';
    if (provider === 'github_releases') return 'GitHub Releases';
    if (provider === 'google_drive') return 'Google Drive';
    if (provider === 'data_url') return 'Embedded File';
    if (provider === 'external_url') return 'External Link';
    return 'No File';
  }

  function extractYouTubeId(url) {
    var raw = String(url || '').trim();
    if (!raw) return '';
    var patterns = [
      /(?:youtube\.com\/watch\?.*v=|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtu\.be\/|youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/i
    ];
    for (var i = 0; i < patterns.length; i++) {
      var m = raw.match(patterns[i]);
      if (m && m[1]) return m[1];
    }
    return '';
  }

  function classifyMediaUrl(url, category) {
    var clean = String(url || '').trim();
    var catUpper = String(category || '').trim().toUpperCase();
    if (!clean) {
      return {
        kind: 'none',
        provider: '',
        url: '',
        isPdf: false,
        isImage: false,
        isYoutube: false,
        isDrive: false,
        isCloudinary: false,
        isLegacyFirebase: false,
        videoId: '',
        embedUrl: ''
      };
    }
    var lower = clean.toLowerCase();
    var pathOnly = lower.split('#')[0].split('?')[0];
    var provider = inferFileProvider(clean);
    var isCloudinary = provider === 'cloudinary';
    var isLegacyFirebase = provider === 'firebase_storage';
    var isDrive = provider === 'google_drive';
    var videoId = provider === 'youtube' ? extractYouTubeId(clean) : '';
    var isYoutube = provider === 'youtube';

    var hasPdfExt = /\.pdf$/i.test(pathOnly) || /%2f[^?&]*\.pdf(?:[?&]|$)/i.test(lower);
    var hasImgExt = /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(pathOnly) || /%2f[^?&]*\.(png|jpe?g|webp|gif|bmp|svg)(?:[?&]|$)/i.test(lower);
    var isDataImg = /^data:image\//i.test(clean);
    var isDataPdf = /^data:application\/pdf/i.test(clean);
    var isCloudinaryRawPdf = isCloudinary && lower.indexOf('/raw/upload/') !== -1;
    var isCloudinaryImgPath = isCloudinary && lower.indexOf('/image/upload/') !== -1 && !hasPdfExt && catUpper !== 'PDF';

    var isPdf = !isYoutube && !isDataImg && (isDataPdf || hasPdfExt || isCloudinaryRawPdf || (catUpper === 'PDF' && !hasImgExt));
    var isImage = !isYoutube && !isPdf && (isDataImg || hasImgExt || isCloudinaryImgPath || (catUpper === 'IMAGE' && !isDrive));

    var kind = 'link';
    if (isYoutube) kind = 'youtube';
    else if (isPdf) kind = 'pdf';
    else if (isImage) kind = 'image';
    else if (isDrive) kind = 'drive';

    return {
      kind: kind,
      provider: provider,
      url: clean,
      isPdf: isPdf,
      isImage: isImage,
      isYoutube: isYoutube,
      isDrive: isDrive,
      isCloudinary: isCloudinary,
      isLegacyFirebase: isLegacyFirebase,
      videoId: videoId,
      embedUrl: videoId ? ('https://www.youtube-nocookie.com/embed/' + videoId) : ''
    };
  }

  function dataUrlToBlob(dataUrl, fallbackMime) {
    var raw = String(dataUrl || '');
    var comma = raw.indexOf(',');
    if (comma < 0) throw new Error('Invalid Data URL for upload.');
    var header = raw.slice(0, comma);
    var mimeMatch = header.match(/^data:([^;,]+)/i);
    var mime = (mimeMatch && mimeMatch[1]) || fallbackMime || 'application/octet-stream';
    var binary = globalObj.atob(raw.slice(comma + 1));
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function uploadFile(fileOrBlob, options) {
    var opts = options || {};
    var onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    if (!fileOrBlob) {
      return Promise.reject(new Error('No file selected for Cloudinary upload.'));
    }

    var uploadBody = fileOrBlob;
    if (typeof fileOrBlob === 'string' && fileOrBlob.indexOf('data:') === 0) {
      try {
        uploadBody = dataUrlToBlob(fileOrBlob, opts.mimeType);
      } catch (e) {
        return Promise.reject(e);
      }
    }

    var totalFallback = Number(uploadBody.size || 0);
    var FormDataCtor = globalObj.FormData;
    var XHR = globalObj.XMLHttpRequest;
    if (!FormDataCtor || !XHR) {
      return Promise.reject(new Error('This environment does not support XMLHttpRequest FormData uploads.'));
    }

    return new Promise(function (resolve, reject) {
      var formData = new FormDataCtor();
      if (opts.fileName && typeof uploadBody === 'object') {
        formData.append('file', uploadBody, String(opts.fileName));
      } else {
        formData.append('file', uploadBody);
      }
      formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

      var xhr = new XHR();
      xhr.open('POST', CLOUDINARY_UPLOAD_URL, true);
      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = function (ev) {
          var total = ev && ev.lengthComputable && ev.total > 0 ? ev.total : totalFallback;
          var loaded = ev ? Number(ev.loaded || 0) : 0;
          var pct = total > 0 ? Math.max(0, Math.min(100, Math.round((loaded / total) * 100))) : 0;
          try { onProgress(pct, loaded, total); } catch (_) {}
        };
      }
      xhr.onload = function () {
        var rawText = '';
        try { rawText = xhr.responseText || ''; } catch (_) {}
        var data = {};
        try { data = rawText ? JSON.parse(rawText) : {}; } catch (_) {}

        if (xhr.status < 200 || xhr.status >= 300) {
          var errMsg = (data && data.error && data.error.message) || ('Cloudinary upload failed (HTTP ' + xhr.status + ')');
          reject(new Error(errMsg));
          return;
        }
        var secureUrl = String(data.secure_url || '').trim();
        var publicId = String(data.public_id || '').trim();
        if (!secureUrl) {
          reject(new Error('Cloudinary response did not include secure_url.'));
          return;
        }
        if (onProgress) {
          try { onProgress(100, totalFallback, totalFallback); } catch (_) {}
        }
        var resourceType = String(data.resource_type || '').toLowerCase();
        var format = String(data.format || '').toLowerCase();
        var isImage = resourceType === 'image' && format !== 'pdf';
        var result = {
          secureUrl: secureUrl,
          fileUrl: secureUrl,
          attachmentUrl: secureUrl,
          publicId: publicId,
          cloudinaryPublicId: publicId,
          resourceType: resourceType,
          format: format,
          bytes: Number(data.bytes || totalFallback || 0),
          originalFilename: String(data.original_filename || opts.fileName || ''),
          thumbnailUrl: isImage ? secureUrl : '',
          fileProvider: 'cloudinary',
          raw: data
        };
        try { globalObj.__egdLastCloudinaryUpload = result; } catch (_) {}
        resolve(result);
      };
      xhr.onerror = function () {
        reject(new Error('Network error while uploading to Cloudinary. Please check your internet connection.'));
      };
      xhr.ontimeout = function () {
        reject(new Error('Cloudinary upload timed out. Please retry on a stable connection.'));
      };
      xhr.onabort = function () {
        reject(new Error('Cloudinary upload was cancelled.'));
      };

      if (onProgress) {
        try { onProgress(0, 0, totalFallback); } catch (_) {}
      }
      xhr.send(formData);
    });
  }

  async function fetchMediaCached(url) {
    var clean = String(url || '').trim();
    if (!clean) throw new Error('Missing media URL');
    if (typeof globalObj.caches !== 'undefined' && globalObj.caches && typeof globalObj.caches.open === 'function') {
      try {
        var cache = await globalObj.caches.open(MEDIA_CACHE_NAME);
        var cachedResp = await cache.match(clean);
        if (cachedResp && cachedResp.ok) return cachedResp.clone();
        var networkResp = await globalObj.fetch(clean);
        if (networkResp && networkResp.ok && (networkResp.type === 'basic' || networkResp.type === 'cors' || networkResp.type === 'default')) {
          try { await cache.put(clean, networkResp.clone()); } catch (_) {}
        }
        return networkResp;
      } catch (_) {}
    }
    return globalObj.fetch(clean);
  }

  var api = {
    CLOUDINARY_CLOUD_NAME: CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_UPLOAD_PRESET: CLOUDINARY_UPLOAD_PRESET,
    CLOUDINARY_UPLOAD_URL: CLOUDINARY_UPLOAD_URL,
    MEDIA_CACHE_NAME: MEDIA_CACHE_NAME,
    uploadFile: uploadFile,
    inferFileProvider: inferFileProvider,
    classifyMediaUrl: classifyMediaUrl,
    getMediaProviderBadge: getMediaProviderBadge,
    extractYouTubeId: extractYouTubeId,
    getItemFileUrl: getItemFileUrl,
    getItemThumbnailUrl: getItemThumbnailUrl,
    fetchMediaCached: fetchMediaCached,
    dataUrlToBlob: dataUrlToBlob
  };

  globalObj.EGD_CLOUDINARY = api;
  globalObj.uploadDevAttachmentToCloudinary = function (file, opts) {
    return uploadFile(file, opts);
  };
  // Backward-compatible alias routed exclusively to Cloudinary unsigned upload (zero Firebase Storage calls).
  globalObj.uploadDevAttachmentToStorage = async function (file, _chapterId, _contentId, onProgress) {
    var res = await uploadFile(file, { onProgress: onProgress });
    return res.secureUrl;
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
