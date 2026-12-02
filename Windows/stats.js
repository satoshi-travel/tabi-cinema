// 利用者数の集計: 端末ごとのランダムな番号を、1日に1回だけ送る。
// 写真・動画・地名・名前などは送らない。送れなかった場合も、アプリの動作には影響しない。
{
  const ENDPOINT = 'https://cwulnisorrucpmglwjtr.supabase.co/rest/v1/rpc/tabi_cinema_log_open';
  const KEY = 'sb_publishable_fa9614S8fN0fiTlZqKz3gQ_uZKQsv-L'; // 公開用のキー(書き込みは集計用の関数だけに限定)
  try {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
    let id = localStorage.getItem('tc_device');
    if (!id || !/^[0-9a-f-]{36}$/.test(id)) { id = crypto.randomUUID(); localStorage.setItem('tc_device', id); }
    if (localStorage.getItem('tc_open_day') !== today) {
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_device: id }),
        keepalive: true
      }).then(r => { if (r.ok) localStorage.setItem('tc_open_day', today); }).catch(() => {});
    }
  } catch (e) { /* 保存できない環境では数えない */ }
}
