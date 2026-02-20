/**
 * Fetches real album cover art from MusicBrainz Cover Art Archive (free, no auth).
 */

const MB_SEARCH = 'https://musicbrainz.org/ws/2/release-group/';
const COVER_ARCHIVE = 'https://coverartarchive.org/release-group/';

export async function getAlbumArtUrl(artist: string, album: string): Promise<string | null> {
  try {
    const query = encodeURIComponent(`artist:"${artist}" AND release:"${album}"`);
    const res = await fetch(MB_SEARCH + '?query=' + query + '&fmt=json&limit=5', {
      headers: { 'User-Agent': 'MusicInvestor/1.0 (https://github.com/musicinvestor)' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rg = data['release-groups']?.[0];
    if (!rg?.id) return null;

    const coverRes = await fetch(COVER_ARCHIVE + rg.id, {
      headers: { 'User-Agent': 'MusicInvestor/1.0 (https://github.com/musicinvestor)' },
    });
    if (!coverRes.ok) return null;
    const coverData = await coverRes.json();
    const img = coverData.images?.[0];
    return img?.image ?? null;
  } catch (_) {
    return null;
  }
}
