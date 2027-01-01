/* Conversas: a coordenação registra a disponibilidade pela pessoa (quando o Nicó não entende ou dá erro) */
(() => {
  const $ = (id) => document.getElementById(id);
  const cab = $('wz-cab');
  if (!cab || !window.wzApi) return;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  cab.insertAdjacentHTML('beforeend', '<button type="button" id="wd-abrir" title="Registrar disponibilidade" aria-label="Registrar disponibilidade" hidden>📅 <span>Datas</span></button>');
  $('wz').insertAdjacentHTML('beforeend', `<div id="wd" hidden><div role="dialog" aria-modal="true" aria-labelledby="wd-titulo">
    <h3 id="wd-titulo">Registrar disponibilidade</h3>
    <div id="wd-corpo"></div>
    <div class="wd-acoes"><button type="button" id="wd-cancelar">Cancelar</button><button type="button" id="wd-salvar">Salvar</button></div>
  </div></div>`);
  document.head.insertAdjacentHTML('beforeend', `<style>
    html body #wz #wz-cab #wd-abrir{width:auto!important;min-height:0!important;flex:0 0 auto;margin:0 0 0 6px!important;padding:6px 12px!important;border:0!important;border-radius:16px!important;box-shadow:none!important;background:#e4e6eb!important;color:#111b21!important;font-size:13px!important;font-weight:700;cursor:pointer}
    html body #wz #wz-cab #wd-abrir[hidden]{display:none!important}
    @media (max-width:560px){#wd-abrir span{display:none}}
    html body #wz #wd{position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(15,18,13,.45)}
    html body #wz #wd[hidden]{display:none}
    #wd>div{display:flex;flex-direction:column;gap:12px;width:100%;max-width:440px;max-height:90vh;max-height:90dvh;box-sizing:border-box;padding:18px;background:#fff;color:#111b21;border-radius:16px;text-align:left}
    #wd h3{margin:0!important;text-align:left!important;font-size:18px!important;color:#111b21!important}
    #wd-corpo{overflow:auto;min-height:0;font-size:14px}
    #wd-corpo p{margin:0 0 8px;text-align:left}
    #wd-corpo blockquote{margin:0 0 10px;padding:8px 10px;background:#f0f2f5;border-radius:10px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:110px;overflow:auto;color:#111b21}
    #wd-corpo h4{margin:12px 0 2px!important;text-align:left!important;font-size:14px!important;color:#111b21!important}
    #wd-corpo label{display:flex;gap:10px;align-items:center;margin:0;padding:7px 2px;text-align:left;font-size:14px;color:#111b21;cursor:pointer}
    #wd-corpo input[type=checkbox]{width:18px!important;height:18px;margin:0!important;flex:0 0 auto;accent-color:#008069}
    #wd-corpo textarea{width:100%!important;box-sizing:border-box;margin:4px 0 0!important;padding:8px 10px!important;border:1px solid #d1d7db!important;border-radius:10px!important;font:inherit;background:#fff;color:#111b21}
    html body #wz #wd button{width:auto!important;min-height:0!important;margin:0!important;padding:9px 16px!important;border:0!important;border-radius:20px!important;box-shadow:none!important;background:#f0f2f5!important;color:#111b21!important;font-weight:700;cursor:pointer}
    #wd .wd-acoes{display:flex;gap:8px;justify-content:flex-end}
    html body #wz #wd #wd-salvar{background:#008069!important;color:#fff!important}
    html body #wz #wd button:disabled{opacity:.5}
  </style>`);

  let dados = null, id = '';
  const fechar = () => { $('wd').hidden = true; dados = null; };
  function mostrarBotao() {
    const atual = cab.dataset.id || '';
    const esconder = cab.hidden || !atual || /^(num|ext):/.test(atual);
    if ($('wd-abrir').hidden !== esconder) $('wd-abrir').hidden = esconder;
    if (atual !== id) fechar();
  }
  new MutationObserver(mostrarBotao).observe(cab, { attributes: true, attributeFilter: ['hidden', 'data-id'] });
  mostrarBotao();

  // o que a pessoa escreveu por último, para conferir sem sair da janela
  const ultimas = () => [...document.querySelectorAll('#wz-msgs .wz-b:not(.minha)')].slice(-3).map(b => {
    const c = b.cloneNode(true);
    c.querySelectorAll('.wz-meta,.wz-acoes,.wz-cita,.wz-reac').forEach(x => x.remove());
    return c.textContent.trim() || (c.querySelector('audio') ? '🎤 Áudio (ouça na conversa)' : '');
  }).filter(Boolean);

  function desenhar() {
    const msgs = ultimas();
    let titulo = null;
    $('wd-corpo').innerHTML = `<p><b>${esc(dados.nome)}</b> · ${esc(dados.mes_nome)}${dados.respondeu ? ' · <b>já respondeu</b> (salvar substitui)' : ''}</p>` +
      (msgs.length ? `<blockquote>${esc(msgs.join('\n'))}</blockquote>` : '') +
      '<p>Marque as datas em que a pessoa <b>PODE</b>.</p><button type="button" id="wd-todas">Marcar / desmarcar todas</button>' +
      dados.compromissos.map(c => {
        const cabeca = c.nome !== titulo ? `<h4>${esc(titulo = c.nome)}</h4>` : '';
        return `${cabeca}<label><input type="checkbox" value="${esc(c.id)}" ${c.pode ? 'checked' : ''}> ${esc(c.turno)}</label>`;
      }).join('') +
      (dados.pede_motivo ? `<h4>Motivo das datas em que não pode (opcional)</h4><textarea id="wd-motivo" rows="2" maxlength="300">${esc(dados.motivo)}</textarea>` : '') +
      (dados.janela ? '<h4>Aviso</h4><label><input type="checkbox" id="wd-avisar" checked> Avisar a pessoa que foi registrado</label>' : '');
    $('wd-todas').onclick = () => {
      const caixas = [...$('wd-corpo').querySelectorAll('input[type=checkbox]')].filter(x => x.id !== 'wd-avisar');
      const marcar = caixas.some(x => !x.checked);
      caixas.forEach(x => x.checked = marcar);
    };
  }

  $('wd-abrir').onclick = async () => {
    const pedido = id = cab.dataset.id;
    dados = null;
    $('wd').hidden = false; $('wd-salvar').disabled = true;
    $('wd-corpo').textContent = 'Carregando...';
    try {
      const r = await window.wzApi('dispo_ver', { membro_id: pedido });
      if ($('wd').hidden || cab.dataset.id !== pedido) return;
      dados = { ...r, membro_id: pedido };
      desenhar(); $('wd-salvar').disabled = false;
    } catch (e) { $('wd-corpo').textContent = e.message; }
  };
  $('wd-cancelar').onclick = fechar;

  $('wd-salvar').onclick = async () => {
    if (!dados) return;
    const d = dados;
    const pode = [...$('wd-corpo').querySelectorAll('input[type=checkbox]:checked')].filter(x => x.id !== 'wd-avisar').map(x => x.value);
    const motivo = $('wd-motivo') ? $('wd-motivo').value : '';
    const avisar = !!($('wd-avisar') && $('wd-avisar').checked);
    $('wd-salvar').disabled = true;
    // nada marcado é uma resposta válida, mas pede confirmação para não gravar sem querer
    if (!pode.length) {
      $('wd').hidden = true;
      const ok = await dlgConfirmar(`Nenhuma data marcada. Registrar que ${d.nome} não pode em nenhuma?`);
      $('wd').hidden = false;
      if (!ok) { $('wd-salvar').disabled = false; return; }
    }
    try {
      const r = await window.wzApi('dispo_salvar', { membro_id: d.membro_id, mes: d.mes, pode, motivo, avisar });
      fechar();
      alert(r.aviso || `Disponibilidade de ${d.nome} registrada.`);
    } catch (e) { $('wd-salvar').disabled = false; alert(e.message); }
  };
})();
