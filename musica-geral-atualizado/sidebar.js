// ── SIDEBAR ADMIN ──
(function() {

  const CSS = `
    .sidebar-admin {
      width: 220px; min-height: 100vh; background: #ffffff;
      border-right: 1px solid #ebebeb;
      display: flex; flex-direction: column;
      position: fixed; left: 0; top: 0; bottom: 0;
      z-index: 99998; transition: transform 0.3s ease;
      overflow-y: auto; scrollbar-width: none;
      font-family: 'Plus Jakarta Sans', sans-serif;
    }
    .sidebar-admin::-webkit-scrollbar { display: none; }
    .sidebar-admin-header { padding: 20px 16px 16px; text-align: center; border-bottom: 1px solid #f0f0ee; }
    .sidebar-admin-header img { width: 44px; height: 44px; border-radius: 13px; display: block; margin: 0 auto 10px; box-shadow: 0 6px 14px -6px rgba(19,23,34,.35); }
    .sidebar-admin-header h2 { color: #131722; font-size: 11px; font-weight: 800; letter-spacing: .12em; line-height: 1.4; margin: 0; text-align: center; font-family: 'Plus Jakarta Sans', sans-serif; }
    .sidebar-admin-nav { padding: 10px 10px; flex: 1; }
    .sidebar-group-label { padding: 14px 10px 6px; color: #9aa1ad; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; font-family: 'Plus Jakarta Sans', sans-serif; }
    .sidebar-nav-item, .sidebar-group-toggle {
      display: flex; align-items: center; gap: 10px; padding: 7px 10px; margin: 1px 0;
      color: #2a2f3a; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none;
      border-radius: 12px; transition: background .15s, color .15s; font-family: 'Plus Jakarta Sans', sans-serif;
    }
    .sidebar-group-toggle { justify-content: space-between; }
    .sidebar-nav-item:hover, .sidebar-group-toggle:hover { background: #f6f7f4; color: #131722; }
    .sidebar-nav-item.ativo { background: #eef2e8; color: #334027; }
    .sidebar-nav-icon {
      width: 30px; height: 30px; border-radius: 9px; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
      background: #f3f4f1; color: #4b5d3a;
    }
    .sidebar-nav-item.ativo .sidebar-nav-icon { background: #4b5d3a; color: #fff; }
    .sidebar-nav-icon svg, .sidebar-nav-sub svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .sidebar-group-toggle .sg-left { display: flex; align-items: center; gap: 10px; }
    .sidebar-group-toggle .sg-arrow { display: inline-flex; color: #9aa1ad; transition: transform 0.2s; }
    .sidebar-group-toggle.aberto .sg-arrow { transform: rotate(90deg); }
    .sidebar-sub-group { display: none; padding: 2px 0 4px; }
    .sidebar-sub-group.aberto { display: block; }
    .sidebar-nav-sub {
      display: flex; align-items: center; gap: 10px; padding: 7px 10px 7px 20px; margin: 1px 0 1px 12px;
      color: #4a505c; font-size: 12.5px; font-weight: 600; cursor: pointer; text-decoration: none;
      border-radius: 0 10px 10px 0; border-left: 2px solid #ebebeb; transition: background .15s, color .15s;
      font-family: 'Plus Jakarta Sans', sans-serif;
    }
    .sidebar-nav-sub svg { color: #9aa1ad; width: 15px; height: 15px; }
    .sidebar-nav-sub:hover { background: #f6f7f4; color: #131722; }
    .sidebar-nav-sub.ativo { color: #334027; background: #eef2e8; border-left-color: #4b5d3a; }
    .sidebar-nav-sub.ativo svg { color: #4b5d3a; }
    .sidebar-admin-footer { padding: 10px; border-top: 1px solid #f0f0ee; }
    .sidebar-btn-sair {
      display: flex; align-items: center; gap: 10px; width: 100%; margin: 4px 0 0; padding: 8px 10px; min-height: 0;
      color: #6b7280; font-size: 13px; font-weight: 600; cursor: pointer; background: none; border: none; border-radius: 12px;
      font-family: 'Plus Jakarta Sans', sans-serif; transition: background .15s, color .15s; text-align: left;
    }
    .sidebar-btn-sair svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; margin-left: 7px; margin-right: 6px; }
    .sidebar-btn-sair:hover { color: #c0362c; background: #fdeeee; }

    .sidebar-overlay { display: none; position: fixed; inset: 56px 0 0 0; background: rgba(15,18,13,0.45); z-index: 99997; }
    .sidebar-overlay.ativo { display: block; }

    .sidebar-topbar { display: none; position: fixed; top: 0; left: 0; right: 0; height: 56px; background: #ffffff; border-bottom: 1px solid #ebebeb; align-items: center; justify-content: space-between; padding: 0 12px; z-index: 99999; gap: 10px; }
    .sidebar-topbar-title { color: #131722; font-size: 12px; font-weight: 800; letter-spacing: .12em; flex: 1; font-family: 'Plus Jakarta Sans', sans-serif; text-align: center; display: flex; align-items: center; justify-content: center; gap: 8px; }
    .sidebar-topbar-title img { width: 26px; height: 26px; border-radius: 8px; }
    .sidebar-btn-menu { background: #fff; border: 1px solid #e6e6e6; border-radius: 12px; cursor: pointer; width: 40px; height: 40px; padding: 0; margin: 0; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
    .sidebar-btn-menu:hover { background: #f6f7f4; }
    .sidebar-btn-menu span { display: block; width: 18px; height: 2px; background: #131722; border-radius: 2px; }

    .sb-spacer { display: none; height: 56px; width: 100%; flex-shrink: 0; }

    .sidebar-admin.sb-desktop-mode { transform: none !important; }
    .sidebar-topbar.sb-desktop-mode { display: none !important; }
    .sb-spacer.sb-desktop-mode { display: none !important; }

    .sidebar-admin.sb-mobile-mode { transform: translateX(-100%); top: 56px; min-height: 0; width: 260px; }
    /* no celular a barra de cima já mostra a logo: o menu abre logo abaixo dela */
    .sidebar-admin.sb-mobile-mode .sidebar-admin-header { display: none; }
    .sidebar-admin.sb-mobile-mode.aberta { transform: translateX(0); box-shadow: 0 24px 60px -12px rgba(19,23,34,.35); }
    .sidebar-topbar.sb-mobile-mode { display: flex; }
    .sb-spacer.sb-mobile-mode { display: block; }

    body.sb-aberta > * { pointer-events: none !important; }
    .sidebar-admin { pointer-events: auto !important; }
    .sidebar-overlay { pointer-events: auto !important; }
    .sidebar-topbar { pointer-events: auto !important; }

    body.sb-mobile.admin-page { display: block !important; padding: 0 !important; }
    body.sb-mobile.admin-page .admin-box {
      width: calc(100% - 24px) !important; max-width: 100% !important;
      margin: 12px auto 20px auto !important; padding-top: 16px !important; box-sizing: border-box !important;
    }

    /* ── Recolher no computador ── */
    .sidebar-admin-header { position: relative; }
    .sb-recolher {
      position: absolute; top: 12px; right: 10px; width: 32px !important; height: 32px; min-height: 0 !important;
      padding: 0 !important; margin: 0 !important; border-radius: 10px !important;
      border: 1px solid #ebebeb !important; background: #fff !important; color: #6b7280 !important;
      display: inline-flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: none !important;
    }
    .sb-recolher:hover { background: #f6f7f4 !important; color: #131722 !important; }
    .sb-recolher svg, .sb-abrir-desk svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .sidebar-admin.sb-mobile-mode .sb-recolher { display: none; }
    .sidebar-admin.sb-desktop-mode.recolhida { transform: translateX(-100%) !important; }
    .sb-abrir-desk {
      display: none; position: fixed; top: 16px; left: 14px; z-index: 99998;
      width: 40px !important; height: 40px; min-height: 0 !important; padding: 0 !important; margin: 0 !important;
      border-radius: 12px !important; border: 1px solid #e6e6e6 !important; background: #fff !important; color: #131722 !important;
      align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 6px 16px -8px rgba(19,23,34,.35) !important;
    }
    .sb-abrir-desk:hover { background: #f6f7f4 !important; }
    .sb-abrir-desk.visivel { display: inline-flex; }
    body.sb-desktop { transition: padding-left .3s ease; }
  `;

  const IC = {
    tarefas: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16M5.5 8h1.5M11 8h2M11 11h2M17 8h1.5"/></svg>',
    disp:  '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/></svg>',
    just:  '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    comp:  '<svg viewBox="0 0 24 24"><path d="M9 5h10M9 12h10M9 19h10"/><circle cx="4.5" cy="5" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="19" r="1.2"/></svg>',
    ger:   '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    usu:   '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M14.5 15.2A4.5 4.5 0 0 1 21 19"/></svg>',
    memb:  '<svg viewBox="0 0 24 24"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
    cad:   '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/></svg>',
    conta: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M18 5l2 2"/></svg>',
    vis:   '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    notif: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
    zap:   '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 1-13.2 8L3 21l1.1-4.6A9 9 0 1 1 21 12z"/><path d="M8.5 10h7M8.5 14h4"/></svg>',
    casa:  '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    recolher: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M16 10l-2 2 2 2"/></svg>',
    menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    sair:  '<svg viewBox="0 0 24 24"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"/></svg>'
  };

  function injetarCSS() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function paginaAtual() {
    return window.location.pathname.split('/').pop() || 'dashboard.html';
  }

  function isMobile() {
    return window.innerWidth <= 1023 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  }

  function navItem(icon, label, href, sub) {
    const pg = paginaAtual();
    const ativo = pg === href ? ' ativo' : '';
    if (sub) return `<a class="sidebar-nav-sub${ativo}" onclick="irPara('${href}')">${icon} ${label}</a>`;
    return `<a class="sidebar-nav-item${ativo}" onclick="irPara('${href}')"><span class="sidebar-nav-icon">${icon}</span> ${label}</a>`;
  }

  function criarSidebar() {
    const pg = paginaAtual();
    const gerenciarPags = ['usuarios-lista.html','membros.html','usuarios-cadastro.html','minha-conta.html','usuarios.html'];
    const gerenciarAberto = gerenciarPags.includes(pg) ? ' aberto' : '';

    // Cria cada elemento separadamente e anexa ao <html>
    // Assim ficam completamente fora do body e de qualquer stacking context

    const overlayEl = document.createElement('div');
    overlayEl.className = 'sidebar-overlay';
    overlayEl.id = 'sb-overlay';
    overlayEl.addEventListener('click', () => sidebarFechar());

    const topbarEl = document.createElement('div');
    topbarEl.className = 'sidebar-topbar';
    topbarEl.innerHTML = `
      <button class="sidebar-btn-menu" onclick="sidebarToggle()">
        <span></span><span></span><span></span>
      </button>
      <span class="sidebar-topbar-title"><img src="icon-192.png" alt="">MÚSICA GERAL</span>
      <div style="width:40px;flex-shrink:0;"></div>
    `;

    const sidebarEl = document.createElement('aside');
    sidebarEl.className = 'sidebar-admin';
    sidebarEl.id = 'sidebar-admin';
    sidebarEl.innerHTML = `
      <div class="sidebar-admin-header"><button class="sb-recolher" onclick="sidebarRecolher()" title="Recolher menu" aria-label="Recolher menu">${IC.recolher}</button><img src="icon-192.png" alt=""><h2>MÚSICA GERAL<br>FORTALEZA</h2></div>
      <nav class="sidebar-admin-nav">
        <div class="sidebar-group-label">MINISTÉRIO</div>
        ${navItem(IC.tarefas,'Tarefas','tarefas.html')}
        ${navItem(IC.disp,'Disponibilidades','disponibilidades.html')}
        ${navItem(IC.just,'Justificativas','justificativas.html')}
        ${navItem(IC.comp,'Compromissos','compromissos.html')}
        ${navItem(IC.zap,'WhatsApp','whatsapp.html')}
        ${navItem(IC.memb,'Coral','coral-painel.html')}
        <div class="sidebar-group-label">CONFIGURAÇÕES</div>
        <div class="sidebar-group-toggle${gerenciarAberto}" id="sb-toggle-ger" onclick="sidebarToggleGrupo('ger')">
          <div class="sg-left"><span class="sidebar-nav-icon">${IC.ger}</span> Gerenciar</div>
          <span class="sg-arrow"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span>
        </div>
        <div class="sidebar-sub-group${gerenciarAberto}" id="sb-grupo-ger">
          ${navItem(IC.usu,'Usuários','usuarios-lista.html',true)}
          ${navItem(IC.memb,'Membros','membros.html',true)}
          ${navItem(IC.cad,'Cadastrar Usuário','usuarios-cadastro.html',true)}
          ${navItem(IC.conta,'Minha Conta','minha-conta.html',true)}
        </div>
        ${navItem(IC.vis,'Visibilidade','visibilidade.html')}
        ${navItem(IC.notif,'Notificações','notificacoes.html')}
      </nav>
      <div class="sidebar-admin-footer">
        ${navItem(IC.casa,'Início do app','index.html')}
        <button class="sidebar-btn-sair" onclick="fazerLogout()">${IC.sair} Sair</button>
      </div>
    `;

    // Anexa ao <html> — fora do body, fora de qualquer stacking context
    document.documentElement.appendChild(overlayEl);
    document.documentElement.appendChild(topbarEl);
    document.documentElement.appendChild(sidebarEl);

    const abrirDesk = document.createElement('button');
    abrirDesk.className = 'sb-abrir-desk';
    abrirDesk.id = 'sb-abrir-desk';
    abrirDesk.title = 'Abrir menu';
    abrirDesk.setAttribute('aria-label', 'Abrir menu');
    abrirDesk.innerHTML = IC.menu;
    abrirDesk.addEventListener('click', () => sidebarRecolher(false));
    document.documentElement.appendChild(abrirDesk);

    // Spacer fica no body para empurrar conteúdo abaixo do topbar
    const spacer = document.createElement('div');
    spacer.className = 'sb-spacer';
    spacer.id = 'sb-spacer';
    document.body.insertBefore(spacer, document.body.firstChild);

    ajustarLayout();
    window.addEventListener('resize', ajustarLayout);
    window.addEventListener('orientationchange', () => setTimeout(ajustarLayout, 150));

    // Esconde itens de admin para agentes
    ocultarItensAdmin();
  }

  async function ocultarItensAdmin() {
    // Aguarda supabase estar disponível
    if (!window.supabase) return;
    try {
      const { data: sessao } = await window.supabase.auth.getSession();
      if (!sessao?.session) return;
      const { data: eu } = await window.supabase
        .from("usuarios").select("papel").eq("id", sessao.session.user.id).single();
      if (!eu || eu.papel === "admin") return;

      // Agente: WhatsApp é só da coordenação admin
      document.querySelectorAll('.sidebar-nav-item[onclick*="whatsapp"], .sidebar-nav-item[onclick*="coral-painel"]').forEach(el => el.style.display = 'none');

      // Agente: esconde apenas "Cadastrar Usuário"
      document.querySelectorAll(".sidebar-nav-sub").forEach(el => {
        const onclick = el.getAttribute("onclick") || "";
        if (onclick.includes("usuarios-cadastro")) {
          el.style.display = "none";
        }
      });
    } catch(e) {}
  }

  function ajustarLayout() {
    const mobile = isMobile();
    const sidebar = document.getElementById('sidebar-admin');
    const topbar = document.querySelector('.sidebar-topbar');
    const spacer = document.getElementById('sb-spacer');
    const overlay = document.getElementById('sb-overlay');

    if (mobile) {
      // Mobile: classes diretas nos elementos (não dependem do body)
      sidebar.classList.add('sb-mobile-mode');
      sidebar.classList.remove('sb-desktop-mode');
      topbar.classList.add('sb-mobile-mode');
      topbar.classList.remove('sb-desktop-mode');
      spacer.classList.add('sb-mobile-mode');
      spacer.classList.remove('sb-desktop-mode');

      document.body.classList.add('sb-mobile');
      document.body.classList.remove('sb-desktop');
      sidebar.classList.remove('recolhida');
      const abM = document.getElementById('sb-abrir-desk');
      if (abM) abM.classList.remove('visivel');
      document.body.style.removeProperty('padding-left');
    } else {
      // Desktop
      sidebar.classList.add('sb-desktop-mode');
      sidebar.classList.remove('sb-mobile-mode', 'aberta');
      topbar.classList.add('sb-desktop-mode');
      topbar.classList.remove('sb-mobile-mode');
      spacer.classList.add('sb-desktop-mode');
      spacer.classList.remove('sb-mobile-mode');
      overlay.classList.remove('ativo');

      document.body.classList.add('sb-desktop');
      document.body.classList.remove('sb-mobile', 'sb-aberta');
      let recolhido = false;
      try { recolhido = localStorage.getItem('sb_recolhido') === '1'; } catch (e) {}
      sidebar.classList.toggle('recolhida', recolhido);
      const ab = document.getElementById('sb-abrir-desk');
      if (ab) ab.classList.toggle('visivel', recolhido);
      document.body.style.setProperty('padding-left', recolhido ? '64px' : '220px', 'important');
    }
  }

  // Recolher / abrir o menu no computador (lembra a escolha)
  window.sidebarRecolher = function(recolher) {
    const sb = document.getElementById('sidebar-admin');
    const novo = (typeof recolher === 'boolean') ? recolher : !sb.classList.contains('recolhida');
    try { localStorage.setItem('sb_recolhido', novo ? '1' : '0'); } catch (e) {}
    ajustarLayout();
  };

  window.sidebarToggle = function() {
    const sidebar = document.getElementById('sidebar-admin');
    const overlay = document.getElementById('sb-overlay');
    const aberta = sidebar.classList.toggle('aberta');
    overlay.classList.toggle('ativo', aberta);
    document.body.classList.toggle('sb-aberta', aberta);
  };

  window.sidebarFechar = function() {
    document.getElementById('sidebar-admin').classList.remove('aberta');
    document.getElementById('sb-overlay').classList.remove('ativo');
    document.body.classList.remove('sb-aberta');
  };

  window.sidebarToggleGrupo = function(id) {
    document.getElementById('sb-grupo-' + id).classList.toggle('aberto');
    document.getElementById('sb-toggle-' + id).classList.toggle('aberto');
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { injetarCSS(); criarSidebar(); });
  } else {
    injetarCSS();
    criarSidebar();
  }

})();