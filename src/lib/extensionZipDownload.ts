import { assetUrl } from './basePath';
import JSZip from 'jszip';

/**
 * Standalone 1-Click ZIP Packager & Downloader for `bhasha-deep-santali-extension.zip`
 * Pre-injects the active window.location.origin as the default BHASHA DEEP server URL.
 * Extracted into its own module so React.lazy(BrowserExtensionModal) splits cleanly without mixed import warnings.
 */
export async function downloadBhashaDeepExtensionZip(): Promise<boolean> {
  const zip = new JSZip();
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const textFiles = [
    'manifest.json',
    'background.js',
    'content.js',
    'content.css',
    'popup.html',
    'popup.css',
    'popup.js',
    'localSantaliDb.js',
    'README.md',
    'data/santali_dictionary.json'
  ];

  const binaryFiles = [
    'icons/icon16.png',
    'icons/icon48.png',
    'icons/icon128.png'
  ];

  await Promise.all(
    textFiles.map(async (filePath) => {
      try {
        const res = await fetch(`${assetUrl('/extension/')}${filePath}`);
        if (res.ok) {
          let text = await res.text();
          if (filePath === 'background.js' || filePath === 'popup.js' || filePath === 'popup.html') {
            text = text.replace(
              /https:\/\/ais-pre-gwcrx7i52zezoifa6fhk42-133730254343\.asia-east1\.run\.app/g,
              currentOrigin
            );
          }
          zip.file(filePath, text);
        }
      } catch {
        // Skip optional file if unavailable
      }
    })
  );

  await Promise.all(
    binaryFiles.map(async (filePath) => {
      try {
        const res = await fetch(`${assetUrl('/extension/')}${filePath}`);
        if (res.ok) {
          const blob = await res.blob();
          zip.file(filePath, blob);
        }
      } catch {
        // Skip optional icon if unavailable
      }
    })
  );

  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const downloadUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = 'bhasha-deep-santali-extension.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 2000);
  return true;
}
