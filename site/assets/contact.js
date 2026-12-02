// お問い合わせの送信と、回答済みのお問い合わせ(公開Q&A)の表示
{
  const BASE = 'https://cwulnisorrucpmglwjtr.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_fa9614S8fN0fiTlZqKz3gQ_uZKQsv-L'; // 公開用のキー(使えるのは送信と公開Q&Aの読み出しだけ)
  const rpc = (name, body) => fetch(BASE + name, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const $ = id => document.getElementById(id);
  const fmt = d => d ? d.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, dd) => `${y}年${+m}月${+dd}日`) : '';

  const list = $('qa-list');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  async function loadQA() {
    try {
      const r = await rpc('tabi_cinema_public_inquiries');
      if (!r.ok) throw new Error(r.status);
      const rows = await r.json();
      list.textContent = '';
      if (!rows.length) { list.append(el('p', 'qa-empty', 'まだ公開しているお問い合わせはありません。')); return; }
      for (const q of rows) {
        const item = el('details', 'qa');
        const sum = el('summary');
        sum.append(el('span', 'qa-cat', q.category), el('span', 'qa-q', q.body));
        const ans = el('div', 'qa-a');
        ans.append(el('p', 'qa-label', '旅シネマからの回答'), el('p', 'qa-text', q.answer), el('p', 'qa-date', `質問 ${fmt(q.asked_on)}／回答 ${fmt(q.answered_on)}`));
        item.append(sum, ans);
        list.append(item);
      }
    } catch (e) {
      list.textContent = '';
      list.append(el('p', 'qa-empty', 'お問い合わせの一覧を読み込めませんでした。時間をおいて開き直してください。'));
    }
  }

  const form = $('contact-form'), msg = $('contact-msg'), btn = $('contact-send'), body = $('contact-body'), count = $('contact-count');
  body.addEventListener('input', () => { count.textContent = `${body.value.length} / 1000`; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const text = body.value.trim();
    msg.className = 'contact-msg';
    if (text.length < 5) { msg.textContent = '5文字以上で書いてください。'; msg.classList.add('err'); body.focus(); return; }
    if (!$('contact-agree').checked) { msg.textContent = '公開についての確認にチェックを入れてください。'; msg.classList.add('err'); return; }
    btn.disabled = true; msg.textContent = '送信しています…';
    try {
      const r = await rpc('tabi_cinema_submit_inquiry', { p_category: $('contact-cat').value, p_body: text, p_hp: $('contact-hp').value });
      if (!r.ok) throw new Error(r.status);
      form.reset(); count.textContent = '0 / 1000';
      msg.textContent = '送信しました。ありがとうございます。回答したものは、このページの「みなさんからのお問い合わせ」に載せます。';
      msg.classList.add('ok');
    } catch (err) {
      msg.textContent = '送信できませんでした。通信の状態を確かめて、もう一度お試しください。';
      msg.classList.add('err');
    } finally { btn.disabled = false; }
  });

  loadQA();
}
