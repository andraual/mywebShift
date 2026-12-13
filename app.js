(function() {
        console.log('app.js loaded. window.Utils:', !!window.Utils, 'window.CONFIG:', !!window.CONFIG);

        const MESES_PT = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        let resumoMes = new Date().getMonth() + 1;
        let resumoAno = new Date().getFullYear();
        
        // Instead of destructuring, use window.Utils directly to avoid scope issues
        // This way, the functions are always accessed from the global namespace

        // Alterna os painéis internos da NFS-e sem recarregar dados ou perder seleções.
        // A implementação fica em src/nfse/tabs.js para também cuidar de teclado,
        // tabindex e foco sem depender da inicialização do Firebase.
        function mostrarNfseAba(aba) {
            if (window.NfseTabs && typeof window.NfseTabs.mostrar === 'function') {
                return window.NfseTabs.mostrar(aba);
            }
        }

        function nfseJaCarregadaParaAlias() {
            if (!window.NfseUI || typeof window.NfseUI.estaCarregada !== 'function') return false;
            const user = window.firebase && window.firebase.auth ? window.firebase.auth().currentUser : null;
            return Boolean(user && window.NfseUI.estaCarregada());
        }

        // Função para navegação entre seções
        function mostrarSecao(secao) {
            const aliasFiscal = secao === 'fiscal';
            let abaNfse = 'emitir';
            if (aliasFiscal) {
                // Compatibilidade: a antiga seção fiscal agora vive dentro da NFS-e.
                secao = 'nfse';
                abaNfse = 'prestador';
            }
            document.getElementById('inicio').style.display = (secao === 'inicio') ? 'flex' : 'none';
            document.getElementById('cadastro').style.display = (secao === 'cadastro') ? 'block' : 'none';
            document.getElementById('calendario').style.display = (secao === 'calendario') ? 'block' : 'none';
            document.getElementById('resumo').style.display = (secao === 'resumo') ? 'block' : 'none';
            document.getElementById('consolidado').style.display = (secao === 'consolidado') ? 'block' : 'none';
            document.getElementById('nfse').style.display = (secao === 'nfse') ? 'block' : 'none';
            // Atualiza o calendário ao entrar na tela
            if (secao === 'calendario' && window.atualizarCalendario) {
                window.atualizarCalendario();
            }
            // Atualiza o resumo ao entrar na tela
            if (secao === 'resumo') {
                verificarAnosDisponiveis(); // Verifica e adiciona novos anos
                setResumoDefaults(); // <-- define mês/ano atual antes de filtrar
                filtrarResumo();
            }
            // Carrega consolidado ao entrar na tela
            if (secao === 'consolidado') {
                setResumoDefaults();
                carregarConsolidado();
            }
            if (secao === 'nfse' && window.NfseUI) {
                // O alias 'fiscal' deve preservar PDF, unidade, competência e
                // conferência quando a NFS-e já foi carregada para o usuário atual.
                if (!aliasFiscal || !nfseJaCarregadaParaAlias()) {
                    window.NfseUI.carregar();
                }
            }
            if (secao === 'nfse') {
                mostrarNfseAba(abaNfse);
            }
            if (secao === 'inicio') {
                plantaoEditandoId = null;
            }
            if (secao === 'cadastro' && !plantaoEditandoId) {
                // Reabilita recorrência para novo plantão
                document.getElementById('recorrenteCheck').disabled = false;
                document.querySelector('#cadastro h2').textContent = 'Cadastrar Novo Plantão';
            }
        }

        // Inicialização do Firebase usando a API compatível
        const firebaseConfig = window.firebaseConfig;
        if (!firebaseConfig) {
            console.error("Configuração do Firebase não encontrada. Crie 'firebase-config.js' a partir do template e carregue-o antes de app.js.");
            // Mostra a tela de login e oculta o app principal
            const loginEl = document.getElementById('login');
            const appContainer = document.querySelector('.container');
            if (loginEl) loginEl.style.display = 'flex';
            if (appContainer) appContainer.style.display = 'none';

            // Exibe mensagem amigável de erro
            const errEl = document.getElementById('loginErro');
            if (errEl) {
                errEl.textContent = 'Configuração do Firebase ausente. Adicione o arquivo firebase-config.js no servidor (ou publique-o) para continuar.';
                errEl.classList.add('show');
            }

            // Desativa ações de login enquanto não houver config
            const loginForm = document.getElementById('loginForm');
            if (loginForm) {
                loginForm.addEventListener('submit', function(e) { e.preventDefault(); });
            }
            const googleBtn = document.getElementById('googleLoginBtn');
            if (googleBtn) {
                googleBtn.disabled = true;
                googleBtn.title = 'Configuração ausente';
            }
            // Interrompe a inicialização para evitar erros posteriores
            return;
        }

        firebase.initializeApp(firebaseConfig);
        firebase.analytics();
        const db = firebase.firestore();
        const auth = firebase.auth();

        // Sincroniza configuração fiscal com o usuário autenticado (ui.js pode ter carregado antes do Firebase).
        if (window.FiscalUI && typeof window.FiscalUI.sincronizarAutenticacao === 'function') {
            window.FiscalUI.sincronizarAutenticacao();
        }
        
        console.log('Firebase inicializado:', {
            projectId: firebaseConfig.projectId,
            authDomain: firebaseConfig.authDomain
        });

        // Controle de exibição: só mostra o app se estiver logado
        function mostrarAppLogado(logado) {
            document.getElementById('login').style.display = logado ? 'none' : 'flex';
            document.querySelector('.container').style.display = logado ? 'block' : 'none';

            if (logado) {
                const user = firebase.auth().currentUser;
                const isContador = user.email === 'contador@contador.com';

                const menuPrincipal = document.querySelector('.main-btns');
                if (menuPrincipal) {
                    menuPrincipal.classList.toggle('main-btns-contador', isContador);
                }

                // Mostra apenas o botão financeiro para o contador
                if (isContador) {
                    document.querySelectorAll('.main-btn').forEach(btn => {
                        if (btn.getAttribute('data-section') !== 'resumo') {
                            btn.style.display = 'none';
                        } else {
                            btn.style.display = 'flex';
                        }
                    });
                } else {
                    // Mostra todos os botões para outros usuários
                    document.querySelectorAll('.main-btn').forEach(btn => {
                        btn.style.display = 'flex';
                    });
                }

                mostrarSecao('inicio');
            }
        }

        // Verifica se está logado ao carregar
        auth.onAuthStateChanged(function(user) {
            mostrarAppLogado(!!user);
        });

        // Sistema de Tema (Claro/Escuro)
        function inicializarTema() {
            // Recupera tema salvo do localStorage
            const temaSalvo = localStorage.getItem('theme') || 'light';
            aplicarTema(temaSalvo);
            
            // Marca o radio button correto
            document.getElementById('themeLight').checked = temaSalvo === 'light';
            document.getElementById('themeDark').checked = temaSalvo === 'dark';
        }

        function aplicarTema(tema) {
            if (tema === 'dark') {
                document.body.classList.add('dark-theme');
            } else {
                document.body.classList.remove('dark-theme');
            }
            localStorage.setItem('theme', tema);
        }

        // Event listeners para mudar tema
        document.getElementById('themeLight').addEventListener('change', function() {
            if (this.checked) {
                aplicarTema('light');
            }
        });

        document.getElementById('themeDark').addEventListener('change', function() {
            if (this.checked) {
                aplicarTema('dark');
            }
        });

        // Inicializar tema ao carregar
        window.addEventListener('DOMContentLoaded', inicializarTema);
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', inicializarTema);
        } else {
            inicializarTema();
        }

        // Materializa progressivamente as ocorrências das séries ativas.
        // Séries sem data de término usam uma janela limitada (src/recurrence.js).
        async function garantirOcorrenciasRecorrentes() {
            const user = firebase.auth().currentUser;
            if (!user || !window.RecurrenceService) return;

            try {
                await window.RecurrenceService.garantirOcorrenciasAtivas(db, {
                    userId: user.uid,
                    montarOcorrencia: montarDadosOcorrencia,
                    serverTimestamp: function () {
                        return firebase.firestore.FieldValue.serverTimestamp();
                    }
                });
            } catch (erro) {
                // A geração é complementar: falhas não devem impedir a exibição
                // dos plantões já existentes.
                console.warn('Não foi possível gerar novas ocorrências recorrentes:', erro);
            }
        }

        // Função para buscar plantões do Firestore e formatar para o calendário
        async function buscarPlantoes() {
            try {
                const user = firebase.auth().currentUser;
                if (!user) {
                    console.warn('Usuário não autenticado ao buscar plantões');
                    return [];
                }

                // Verifica cache
                if (cache.plantoes && Date.now() - cache.timestamp < cache.TTL) {
                    return cache.plantoes;
                }

                await garantirOcorrenciasRecorrentes();

                const snapshot = await db.collection("plantoes").where("userId", "==", user.uid).get();
                const eventos = [];
                
                snapshot.forEach(doc => {
                    try {
                        const p = doc.data();
                        const horas = window.Utils.numero(p.tempoPlantao);
                        eventos.push({
                            id: doc.id,
                            title: `Plantão - ${p.local}`,
                            start: `${p.data}T${p.horaInicio}`,
                            end: moment(`${p.data}T${p.horaInicio}`).add(horas, 'hours').format('YYYY-MM-DDTHH:mm'),
                            local: p.local,
                            horaInicio: p.horaInicio,
                            valorHora: window.Utils.numero(p.valorHora),
                            horas: horas,
                            // Prefere valorTotal gravado; senão calcula (tolerante a string/número)
                            total: (p.valorTotal != null ? window.Utils.numero(p.valorTotal) : (window.Utils.numero(p.valorHora) * horas)).toFixed(2),
                            observacoes: p.observacoes,
                            serieId: p.serieId || null,
                            ocorrenciaData: p.ocorrenciaData || p.data
                        });
                    } catch (erro) {
                        console.error('Erro ao processar plantão:', erro);
                    }
                });

                // Armazena em cache
                cache.plantoes = eventos;
                cache.timestamp = Date.now();
                
                return eventos;
            } catch (erro) {
                console.error('Erro ao buscar plantões:', erro);
                mostrarErro('Erro ao buscar plantões. Tente novamente.');
                return [];
            }
        }        // Inicializa o calendário
        $(document).ready(function() {
            // Função para calcular altura do calendário baseada no dispositivo
            function getCalendarHeight() {
                const isMobile = window.innerWidth <= 768;
                if (isMobile) {
                    // Em dispositivos móveis, usa altura automática
                    return 'auto';
                } else {
                    // Em desktop, mantém altura calculada
                    return Math.max(520, $(window).height() - 220);
                }
            }

            // Inicializa o calendário com altura responsiva
            $('#calendar').fullCalendar({
                locale: 'pt-br',
                firstDay: 1,
                header: {
                    left: 'prev,next today',
                    center: 'title',
                    right: 'month,agendaWeek,agendaDay'
                },
                defaultView: 'month',
                editable: false,
                eventLimit: true,
                events: [],
                height: getCalendarHeight(),
                aspectRatio: window.innerWidth <= 768 ? 1.2 : 1.35,
                dayClick: function(date, jsEvent, view) {
                    // Formata a data no formato YYYY-MM-DD
                    const dataFormatada = date.format('YYYY-MM-DD');
                    const dataExibicao = date.format('DD/MM/YYYY');
                    
                    // Cria o modal de confirmação
                    const confirmacao = `
                        <div class="popup-content" style="text-align: center;">
                            <p style="font-size: 18px; margin-bottom: 20px;">📅 Deseja cadastrar um plantão para o dia <strong>${dataExibicao}</strong>?</p>
                            <div class="popup-actions">
                                <button class="popup-btn" onclick="cadastrarPlantaoComData('${dataFormatada}')">✅ Sim, cadastrar</button>
                                <button class="popup-btn" onclick="fecharPopup()">❌ Cancelar</button>
                            </div>
                        </div>
                    `;
                    
                    const modal = document.createElement('div');
                    modal.style.position = 'fixed';
                    modal.style.top = '50%';
                    modal.style.left = '50%';
                    modal.style.transform = 'translate(-50%, -50%)';
                    modal.style.background = 'white';
                    modal.style.padding = '20px';
                    modal.style.borderRadius = '8px';
                    modal.style.boxShadow = '0 0 10px rgba(0,0,0,0.1)';
                    modal.style.zIndex = '9999';
                    modal.style.width = 'calc(100vw - 40px)';
                    modal.style.maxWidth = '420px';
                    modal.innerHTML = confirmacao;
                    modal.id = 'popupModal';
                    
                    // Adiciona backdrop
                    const backdrop = document.createElement('div');
                    backdrop.id = 'popupBackdrop';
                    backdrop.style.position = 'fixed';
                    backdrop.style.top = '0';
                    backdrop.style.left = '0';
                    backdrop.style.width = '100%';
                    backdrop.style.height = '100%';
                    backdrop.style.background = 'rgba(0,0,0,0.5)';
                    backdrop.style.zIndex = '9998';
                    backdrop.onclick = fecharPopup;
                    document.body.appendChild(backdrop);
                    document.body.appendChild(modal);
                },
                eventClick: function(calEvent, jsEvent, view) {
                    const esc = window.Utils.escaparHtml;
                    const confirmacao = `
                        <div class="popup-content" style="text-align: center;">
                            <p><strong>Plantão:</strong> ${esc(calEvent.title)}</p>
                            <p><strong>Local:</strong> ${esc(calEvent.local)}</p>
                            <p><strong>Hora de início:</strong> ${esc(calEvent.horaInicio || '—')}</p>
                            <p><strong>Horas trabalhadas:</strong> ${window.Utils.numero(calEvent.horas)} h</p>
                            <p><strong>Valor por hora:</strong> R$ ${window.Utils.numero(calEvent.valorHora).toFixed(2)}</p>
                            <p><strong>Total:</strong> R$ ${window.Utils.numero(calEvent.total).toFixed(2)}</p>
                            ${calEvent.observacoes ? `<p><strong>Observações:</strong> ${esc(calEvent.observacoes)}</p>` : ''}
                            <div class="popup-actions">
                                <button class="popup-btn popup-btn-calendario" onclick="adicionarPlantaoAoCalendario('${calEvent.id}')">📅 Adicionar ao calendário</button>
                                ${calEvent.serieId ? `<button class="popup-btn popup-btn-calendario" onclick="adicionarSerieAoCalendario('${calEvent.serieId}', '${calEvent.ocorrenciaData}')">📅 Adicionar série</button>` : ''}
                                <button class="popup-btn" onclick="editarPlantao('${calEvent.id}')">✏️ Editar</button>
                                <button class="popup-btn" onclick="excluirPlantao('${calEvent.id}')">🗑️ Excluir</button>
                                <button class="popup-btn" onclick="fecharPopup()">Cancelar</button>
                            </div>
                        </div>
                    `;
                    const modal = document.createElement('div');
                    modal.style.position = 'fixed';
                    modal.style.top = '50%';
                    modal.style.left = '50%';
                    modal.style.transform = 'translate(-50%, -50%)';
                    modal.style.background = 'white';
                    modal.style.padding = '20px';
                    modal.style.borderRadius = '8px';
                    modal.style.boxShadow = '0 0 10px rgba(0,0,0,0.1)';
                    modal.style.zIndex = '9999'; // Garante que o modal fique acima de outros elementos
                    modal.style.width = 'calc(100vw - 40px)';
                    modal.style.maxWidth = '520px';
                    modal.innerHTML = confirmacao;

                    modal.id = 'popupModal'; // Adiciona um ID ao modal para facilitar a manipulação
                    
                    // Adiciona backdrop e fecha ao clicar fora
                    const backdrop = document.createElement('div');
                    backdrop.id = 'popupBackdrop';
                    backdrop.style.position = 'fixed';
                    backdrop.style.top = '0';
                    backdrop.style.left = '0';
                    backdrop.style.width = '100%';
                    backdrop.style.height = '100%';
                    backdrop.style.background = 'rgba(0,0,0,0.5)';
                    backdrop.style.zIndex = '9998';
                    backdrop.onclick = fecharPopup;
                    document.body.appendChild(backdrop);
                    document.body.appendChild(modal);
                }
            });

            // Função global para atualizar o calendário ao entrar na tela
            window.atualizarCalendario = async function() {
                const eventos = await buscarPlantoes();
                $('#calendar').fullCalendar('removeEvents');
                $('#calendar').fullCalendar('addEventSource', eventos);
            };            // Ajusta altura do calendário ao redimensionar a janela com debounce
            $(window).on('resize', window.Utils.debounce(function() {
                const isMobile = window.innerWidth <= 768;
                try {
                    if (isMobile) {
                        // Em dispositivos móveis, usa altura automática
                        $('#calendar').fullCalendar('option', 'height', 'auto');
                        $('#calendar').fullCalendar('option', 'aspectRatio', 1.2);
                    } else {
                        // Em desktop, usa altura calculada
                        const h = Math.max(520, $(window).height() - 220);
                        $('#calendar').fullCalendar('option', 'height', h);
                        $('#calendar').fullCalendar('option', 'aspectRatio', 1.35);
                    }
                    $('#calendar').fullCalendar('render');
                } catch (e) {
                    console.warn('Erro ao ajustar altura do FullCalendar:', e);
                }
            }, CONFIG.DEBOUNCE_RESIZE)).trigger('resize');
        });

        // Função para filtrar o resumo financeiro
        async function filtrarResumo() {
            try {
                const mes = String(resumoMes).padStart(2, '0');
                const ano = String(resumoAno);
                const resumoContent = document.getElementById('resumoContent');
                const user = firebase.auth().currentUser;
                
                if (!user) {
                    resumoContent.innerHTML = "<p>Usuário não autenticado.</p>";
                    return;
                }

                const snapshot = await db.collection("plantoes").where("userId", "==", user.uid).get();
                const resumoPorLocal = {};

                snapshot.forEach(doc => {
                    try {
                        const p = doc.data();
                        if (p.data && p.data.startsWith(`${ano}-${mes}`)) {
                            if (!resumoPorLocal[p.local]) {
                                resumoPorLocal[p.local] = { horas: 0, valor: 0, plantoes: [] };
                            }
                            const horas = window.Utils.numero(p.tempoPlantao);
                            const valorHora = window.Utils.numero(p.valorHora);
                            const valorTotal = (p.valorTotal != null) ? window.Utils.numero(p.valorTotal) : (horas * valorHora);
                            resumoPorLocal[p.local].horas += horas;
                            resumoPorLocal[p.local].valor += valorTotal;
                            resumoPorLocal[p.local].plantoes.push({
                                id: doc.id,
                                data: p.data,
                                horaInicio: p.horaInicio || '',
                                tempoPlantao: horas,
                                valorHora: valorHora,
                                valorTotal: valorTotal,
local: p.local,
                            horaInicio: p.horaInicio || '',
                                observacoes: p.observacoes || ''
                            });
                        }
                    } catch (erro) {
                        console.error('Erro ao processar documento:', erro);
                    }
                });

                let html = '';
                Object.keys(resumoPorLocal).forEach(local => {
                    resumoPorLocal[local].plantoes.sort((a, b) => {
                        if (a.data !== b.data) return a.data.localeCompare(b.data);
                        return (a.horaInicio || '').localeCompare(b.horaInicio || '');
                    });

                    html += `
                        <div class="summary-item">
                            <h3>${window.Utils.escaparHtml(local)}</h3>
                            <div class="resumo-wrapper">
                                <table>
                                    <thead>
                                        <tr>
                                            <th style="border-bottom:1px solid #ccc; padding:4px;">Dia</th>
                                            <th style="border-bottom:1px solid #ccc; padding:4px;">Horas</th>
                                            <th style="border-bottom:1px solid #ccc; padding:4px;">Valor Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
        ${resumoPorLocal[local].plantoes.map(p => `
            <tr onclick="abrirPopupResumo('${p.id}')" style="cursor:pointer;">
                <td style="padding:4px;">${p.data.split('-').reverse().join('/')}</td>
                <td style="padding:4px; text-align:center;">${p.tempoPlantao}</td>
                <td style="padding:4px; text-align:right;">${p.valorTotal ? 'R$ ' + Number(p.valorTotal).toLocaleString('pt-BR', {minimumFractionDigits: 2}) : '-'}</td>
            </tr>
        `).join('')}
    </tbody>
                                </table>
                            </div>
                            <p><strong>Total de horas:</strong> ${resumoPorLocal[local].horas}</p>
                            <p><strong>Valor total:</strong> R$ ${resumoPorLocal[local].valor.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</p>
                        </div>
                    `;
                });

                if (!html) {
                    html = `<p>Nenhum plantão encontrado para o período selecionado.</p>`;
                }

                resumoContent.innerHTML = html;
                atualizarResumoTotal(resumoPorLocal);
                // Guarda dados do período atual para exportação (CSV/PDF/ICS)
                window.__resumoAtual = { mes: parseInt(mes), ano: ano, resumoPorLocal };
            } catch (erro) {
                console.error('Erro ao filtrar resumo:', erro);
                mostrarErro('Erro ao carregar resumo financeiro. Tente novamente.');
            }
        }

        // Garante/atualiza o perfil em usuarios/{uid} após login (email ou Google)
        async function garantirPerfil(user) {
            if (!user) return;
            try {
                const nome = user.displayName || user.email || 'Usuário';
                await db.collection('usuarios').doc(user.uid).set({
                    nome: nome,
                    email: user.email || '',
                    criadoEm: firebase.firestore.FieldValue.serverTimestamp(),
                    ultimoAcesso: firebase.firestore.FieldValue.serverTimestamp()
                }, { merge: true });
            } catch (erro) {
                console.error('Erro ao garantir perfil do usuário:', erro);
            }
        }

        // Login com Email e Senha
        document.getElementById('loginForm').addEventListener('submit', async function(e) {
            e.preventDefault();
            const email = document.getElementById('loginEmail').value;
            const senha = document.getElementById('loginSenha').value;
            const erroDiv = document.getElementById('loginErro');
            const sucessoDiv = document.getElementById('loginSucesso');
            erroDiv.classList.remove('show');
            sucessoDiv.classList.remove('show');
            
            try {
                console.log('Tentando login com:', email);
                const cred = await auth.signInWithEmailAndPassword(email, senha);
                await garantirPerfil(cred.user);
                console.log('Login bem-sucedido!');
                // O onAuthStateChanged já cuida da navegação
            } catch (error) {
                console.error('Erro de login:', error.code, error.message);
                
                // Mensagens de erro mais específicas
                let mensagem = 'E-mail ou senha inválidos.';
                if (error.code === 'auth/user-not-found') {
                    mensagem = 'Usuário não encontrado. Crie uma nova conta.';
                } else if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-login-credentials' || error.code === 'auth/invalid-credential') {
                    mensagem = 'E-mail ou senha inválidos.';
                } else if (error.code === 'auth/invalid-email') {
                    mensagem = 'E-mail inválido.';
                } else if (error.code === 'auth/user-disabled') {
                    mensagem = 'Usuário desabilitado.';
                } else if (error.code === 'auth/operation-not-allowed') {
                    mensagem = 'O login com e-mail/senha não está habilitado no Firebase.';
                } else if (error.code === 'auth/account-exists-with-different-credential') {
                    mensagem = 'Já existe uma conta com este e-mail usando outro método de login.';
                } else if (error.code === 'auth/too-many-requests') {
                    mensagem = 'Muitas tentativas. Tente mais tarde.';
                } else {
                    // Exibe código e mensagem para diagnósticos (config/domínios/providers)
                    mensagem = `Erro (${error.code}): ${error.message}`;
                }
                
                erroDiv.textContent = mensagem;
                erroDiv.classList.add('show');
                console.log('Mensagem exibida:', mensagem);
            }
        });

        // Google Login
        document.getElementById('googleLoginBtn').addEventListener('click', async function() {
            const erroDiv = document.getElementById('loginErro');
            const sucessoDiv = document.getElementById('loginSucesso');
            erroDiv.classList.remove('show');
            sucessoDiv.classList.remove('show');
            
            try {
                const provider = new firebase.auth.GoogleAuthProvider();
                console.log('Iniciando login com Google...');
                const cred = await auth.signInWithPopup(provider);
                await garantirPerfil(cred.user);
                console.log('Login com Google bem-sucedido!');
            } catch (error) {
                console.error('Erro no login com Google:', error.code, error.message);
                let mensagem = 'Erro ao fazer login com Google.';
                if (error.code === 'auth/popup-closed-by-user') {
                    mensagem = 'Login cancelado.';
                } else if (error.code === 'auth/network-request-failed') {
                    mensagem = 'Erro de conexão.';
                } else if (error.code === 'auth/operation-not-allowed') {
                    mensagem = 'O login com Google não está habilitado no Firebase.';
                } else if (error.code === 'auth/account-exists-with-different-credential') {
                    mensagem = 'Já existe uma conta com este e-mail usando outro método de login. Use a tela de login com e-mail e senha.';
                } else if (error.code === 'auth/too-many-requests') {
                    mensagem = 'Muitas tentativas. Tente mais tarde.';
                } else {
                    mensagem = `Erro (${error.code}): ${error.message}`;
                }
                erroDiv.textContent = mensagem;
                erroDiv.classList.add('show');
            }
        });

        // Link para criar conta
        document.getElementById('criarContaLink').addEventListener('click', function(e) {
            e.preventDefault();
            mostrarFormularioCriaConta();
        });

        // Link para voltar ao login
        document.getElementById('voltarLoginLink').addEventListener('click', function(e) {
            e.preventDefault();
            voltarAoLogin();
        });

        // Formulário de criar conta
        document.getElementById('criarContaForm').addEventListener('submit', async function(e) {
            e.preventDefault();
            const nome = document.getElementById('criarNome').value;
            const email = document.getElementById('criarEmail').value;
            const senha = document.getElementById('criarSenha').value;
            const senhaConfirm = document.getElementById('criarSenhaConfirm').value;
            const termos = document.getElementById('criarTermos').checked;
            const erroDiv = document.getElementById('criarContaErro');
            const sucessoDiv = document.getElementById('criarContaSucesso');
            
            erroDiv.classList.remove('show');
            sucessoDiv.classList.remove('show');
            
            // Validações
            if (senha !== senhaConfirm) {
                erroDiv.textContent = 'As senhas não conferem.';
                erroDiv.classList.add('show');
                return;
            }
            
            if (senha.length < 6) {
                erroDiv.textContent = 'A senha deve ter mínimo 6 caracteres.';
                erroDiv.classList.add('show');
                return;
            }
            
            if (!termos) {
                erroDiv.textContent = 'Você deve concordar com os termos de serviço.';
                erroDiv.classList.add('show');
                return;
            }
            
            try {
                console.log('Criando conta para:', email);
                
                // Criar usuário
                const userCredential = await auth.createUserWithEmailAndPassword(email, senha);
                const user = userCredential.user;

                // Atualiza o nome de exibição para refletir o cadastro
                try { await user.updateProfile({ displayName: nome }); } catch (e) { /* opcional */ }

                // Salvar nome no Firestore (timestamps do servidor)
                await db.collection('usuarios').doc(user.uid).set({
                    nome: nome,
                    email: email,
                    criadoEm: firebase.firestore.FieldValue.serverTimestamp(),
                    ultimoAcesso: firebase.firestore.FieldValue.serverTimestamp()
                }, { merge: true });
                
                console.log('Conta criada com sucesso!');
                sucessoDiv.textContent = 'Conta criada com sucesso! Redirecionando...';
                sucessoDiv.classList.add('show');
                
                // Aguardar um pouco antes de redirecionar
                setTimeout(() => {
                    // O onAuthStateChanged já cuida da navegação
                }, 1500);
                
            } catch (error) {
                console.error('Erro ao criar conta:', error.code, error.message);
                
                let mensagem = 'Erro ao criar conta.';
                if (error.code === 'auth/email-already-in-use') {
                    mensagem = 'Este e-mail já está registrado.';
                } else if (error.code === 'auth/invalid-email') {
                    mensagem = 'E-mail inválido.';
                } else if (error.code === 'auth/weak-password') {
                    mensagem = 'Senha muito fraca.';
                } else if (error.code === 'auth/network-request-failed') {
                    mensagem = 'Erro de conexão.';
                } else if (error.code === 'auth/operation-not-allowed') {
                    mensagem = 'O cadastro com e-mail/senha não está habilitado no Firebase.';
                } else if (error.code === 'auth/account-exists-with-different-credential') {
                    mensagem = 'Já existe uma conta com este e-mail usando outro método de login.';
                } else if (error.code === 'auth/too-many-requests') {
                    mensagem = 'Muitas tentativas. Tente mais tarde.';
                } else {
                    mensagem = `Erro [${error.code}]: ${error.message}`;
                }
                
                erroDiv.textContent = mensagem;
                erroDiv.classList.add('show');
            }
        });

        // Funções para alternar entre login e criar conta
        function mostrarFormularioCriaConta() {
            document.getElementById('login').style.display = 'none';
            document.getElementById('criarContaModal').style.display = 'flex';
            document.getElementById('criarNome').focus();
        }

        function voltarAoLogin() {
            document.getElementById('criarContaModal').style.display = 'none';
            document.getElementById('login').style.display = 'flex';
            document.getElementById('loginEmail').focus();
        }

        // Função para adicionar anos dinamicamente aos selects (Resumo e Consolidado)
        function adicionarAnoAoResumo(ano) {
            const anoString = String(ano);
            ['anoResumo', 'anoConsolidado'].forEach(id => {
                const anoSelect = document.getElementById(id);
                if (!anoSelect) return;
                const exists = Array.from(anoSelect.options).some(opt => opt.value === anoString);
                if (exists) return;
                const opt = document.createElement('option');
                opt.value = anoString;
                opt.text = anoString;
                anoSelect.appendChild(opt);
                // Ordena as opções numericamente
                const opcoes = Array.from(anoSelect.options);
                opcoes.sort((a, b) => Number(a.value) - Number(b.value));
                anoSelect.innerHTML = '';
                opcoes.forEach(o => anoSelect.appendChild(o));
            });
        }
        
        // Cache simples
        const cache = {
            plantoes: null,
            timestamp: null,
            TTL: window.CONFIG.CACHE_TTL
        };

        function invalidarCachePlantoes() {
            cache.plantoes = null;
            cache.timestamp = null;
        }

        async function sincronizarDadosAposSalvar() {
            invalidarCachePlantoes();

            if (window.atualizarCalendario) {
                await window.atualizarCalendario();
            }

            const resumoEl = document.getElementById('resumo');
            if (resumoEl && resumoEl.style.display !== 'none') {
                filtrarResumo();
            }

            const consolidadoEl = document.getElementById('consolidado');
            if (consolidadoEl && consolidadoEl.style.display !== 'none') {
                carregarConsolidado();
            }
        }

        // Validação de plantão
        function validarPlantao(data) {
            const erros = [];
            if (!data.data) erros.push('Data é obrigatória');
            if (!data.horaInicio) erros.push('Hora de início é obrigatória');
            if (data.tempoPlantao <= 0) erros.push('Tempo deve ser maior que 0');
            if (!data.local) erros.push('Local é obrigatório');
            if (data.valorHora < 0) erros.push('Valor por hora não pode ser negativo');
            return { valido: erros.length === 0, erros };
        }

        // Mostrar erro ao usuário
        function mostrarErro(mensagem) {
            console.error(mensagem);
            alert(mensagem);
        }

        // Mostrar sucesso ao usuário
        function mostrarSucesso(mensagem) {
            console.log(mensagem);
        }

        // Verificar e adicionar anos dos plantões existentes
        async function verificarAnosDisponiveis() {
            const user = firebase.auth().currentUser;
            if (!user) return;
            
            try {
                const snapshot = await db.collection("plantoes").where("userId", "==", user.uid).get();
                const anos = new Set();
                
                snapshot.forEach(doc => {
                    const p = doc.data();
                    if (p.data) {
                        const ano = Number(p.data.split('-')[0]);
                        anos.add(ano);
                    }
                });
                
                // Adiciona cada ano encontrado
                anos.forEach(ano => adicionarAnoAoResumo(ano));
            } catch (error) {
                console.error("Erro ao verificar anos disponíveis:", error);
            }
        }
        
        // Função auxiliar para verificar e atualizar anos
        function atualizarValorHora() {
            const data = document.getElementById('data').value;
            const local = document.getElementById('local').value;
            const valorHoraInput = document.getElementById('valorHora');

            if (!data || !local) {
                valorHoraInput.value = '';
                return;
            }

            const diaSemana = window.Utils.obterDiaSemana(data);
            const valor = window.Utils.obterValorPorLocal(local, diaSemana);
            
            if (valor !== null) {
                valorHoraInput.value = valor;
            }
        }
        
        // Adiciona listeners para atualizar o valor ao mudar data ou local
        document.getElementById('data').addEventListener('change', function() {
            atualizarValorHora();
            atualizarInfoRecorrencia();
        });
        document.getElementById('local').addEventListener('change', atualizarValorHora);        // Função auxiliar para formatar data no formato brasileiro sem problemas de fuso horário
        function formatarDataBR(data) {
            const dia = String(data.getDate()).padStart(2, '0');
            const mes = String(data.getMonth() + 1).padStart(2, '0');
            const ano = data.getFullYear();
            return `${dia}/${mes}/${ano}`;
        }

        function formatarDataISO(data) {
            const dia = String(data.getDate()).padStart(2, '0');
            const mes = String(data.getMonth() + 1).padStart(2, '0');
            const ano = data.getFullYear();
            return `${ano}-${mes}-${dia}`;
        }

        // Monta a regra de recorrência a partir do formulário.
        // A geração/materialização das ocorrências fica em src/recurrence.js.
        function obterRegraRecorrenciaFormulario() {
            const dataInicial = document.getElementById('data').value;
            if (!dataInicial) return null;

            const tipo = document.getElementById('tipoRecorrencia').value;
            const semData = document.getElementById('terminoSemData') &&
                document.getElementById('terminoSemData').checked;
            const dataFim = semData ? null : document.getElementById('dataFim').value;

            return {
                dataInicial: dataInicial,
                dataFim: dataFim,
                tipo: tipo,
                excecoes: [],
                geradoAte: null
            };
        }

        // Mantido para o preview da interface e compatibilidade com chamadas existentes.
        function calcularDatasRecorrencia() {
            const regra = obterRegraRecorrenciaFormulario();
            if (!regra || !window.Recurrence) return [];

            const resultado = window.Recurrence.gerarOcorrencias(regra, {
                hoje: new Date(),
                incluirPassadas: false
            });

            return resultado.datas
                .map(function (data) { return window.Recurrence.parseDataISO(data); })
                .filter(Boolean);
        }

        // Monta os dados de uma ocorrência a partir da série (ou dos dados-base no cadastro).
        function montarDadosOcorrencia(base, dataISO, userId) {
            const valorHoraData = window.Utils.calcularValorHoraPara(
                base.local,
                dataISO,
                base.valorHora,
                base.valorHoraFimSemana
            );
            const calculo = window.Utils.calcularValorTotal(
                valorHoraData,
                base.tempoPlantao,
                base.valorCheio,
                base.valorBonus
            );

            return {
                data: dataISO,
                horaInicio: base.horaInicio,
                tempoPlantao: base.tempoPlantao,
                local: base.local,
                valorHora: calculo.valorHora,
                valorCheio: base.valorCheio != null ? base.valorCheio : null,
                valorBonus: base.valorBonus != null ? base.valorBonus : null,
                valorTotal: calculo.valorTotal,
                observacoes: [base.observacoes, '(Recorrente)'].filter(Boolean).join(' '),
                userId: userId,
                recorrente: true
            };
        }

        let plantaoEditandoId = null;
        let origemEdicao = null; // Variável para armazenar a origem da edição
        
        async function editarPlantao(id, origem) {
            fecharPopup();
            plantaoEditandoId = id; // Define o ID do plantão sendo editado
            origemEdicao = origem; // Define a origem da edição (calendário ou financeiro)

            const doc = await db.collection("plantoes").doc(id).get();
            const plantao = doc.data();

            if (!plantao) {
                alert("Plantão não encontrado!");
                return;
            }            document.getElementById('data').value = plantao.data;
            document.getElementById('horaInicio').value = plantao.horaInicio;
            document.getElementById('tempoPlantao').value = window.Utils.numero(plantao.tempoPlantao);
            document.getElementById('local').value = plantao.local;
            document.getElementById('valorHora').value = window.Utils.numero(plantao.valorHora);
            document.getElementById('observacoes').value = plantao.observacoes || '';

            // Carrega valor cheio se existir
            if (plantao.valorCheio != null) {
                document.getElementById('valorCheioCheck').checked = true;
                document.getElementById('valorCheio').value = window.Utils.numero(plantao.valorCheio);
                document.getElementById('valorCheioGroup').style.display = 'block';
                document.getElementById('valorHora').disabled = true;
            }

            // Carrega bônus se existir
            if (plantao.valorBonus != null) {
                document.getElementById('bonusCheck').checked = true;
                document.getElementById('valorBonus').value = window.Utils.numero(plantao.valorBonus);
                document.getElementById('bonusGroup').style.display = 'block';
            }

            // Desabilita recorrência no modo edição
            document.getElementById('recorrenteCheck').checked = false;
            document.getElementById('recorrenteCheck').disabled = true;
            document.getElementById('recorrenciaGroup').style.display = 'none';
            
            // Adiciona aviso sobre edição
            const formTitle = document.querySelector('#cadastro h2');
            formTitle.textContent = 'Editar Plantão';

            mostrarSecao('cadastro');
        }
        
        // Atualize a função de salvar o plantão para retornar à origem
        document.getElementById('plantaoForm').addEventListener('submit', async function(e) {
            e.preventDefault();

            const data = document.getElementById('data').value;
            const horaInicio = document.getElementById('horaInicio').value;
            const tempoPlantao = document.getElementById('tempoPlantao').value;
            const local = document.getElementById('local').value;
            const valorHora = document.getElementById('valorHora').value;
            const valorCheioCheck = document.getElementById('valorCheioCheck').checked;
            const valorCheio = document.getElementById('valorCheio').value;
            const bonusCheck = document.getElementById('bonusCheck').checked;
            const valorBonus = document.getElementById('valorBonus').value;
            const observacoes = document.getElementById('observacoes').value;
            const recorrenteCheck = document.getElementById('recorrenteCheck').checked;

            // Validação
            const validacao = validarPlantao({
                data, horaInicio, tempoPlantao, local, 
                valorHora, valorCheio: valorCheio || undefined, 
                valorBonus: valorBonus || undefined
            });
            
            if (!validacao.valido) {
                mostrarErro(validacao.erros.join('\n'));
                return;
            }

            const user = firebase.auth().currentUser;
            if (!user) {
                alert("Usuário não autenticado!");
                return;
            }

            // Cálculo centralizado (mesma regra do app: valorCheio tem prioridade)
            const bonusValor = bonusCheck && valorBonus ? window.Utils.numero(valorBonus) : 0;
            const calculo = window.Utils.calcularValorTotal(
                valorHora,
                tempoPlantao,
                valorCheioCheck ? valorCheio : null,
                bonusValor
            );
            let valorHoraFinal = calculo.valorHora;
            let valorTotal = calculo.valorTotal;

            try {                if (plantaoEditandoId) {
                    // Modo edição - não permite recorrência
                    const plantao = {
                        data,
                        horaInicio,
                        tempoPlantao,
                        local,
                        valorHora: valorHoraFinal,
                        valorCheio: valorCheioCheck && valorCheio ? Number(valorCheio) : null,
                        valorBonus: bonusCheck && valorBonus ? Number(valorBonus) : null,
                        valorTotal,
                        observacoes,
                        userId: user.uid
                    };

                    const idAtualizado = plantaoEditandoId;
                    await db.collection("plantoes").doc(idAtualizado).update(plantao);
                    console.log("Plantão atualizado com sucesso!");
                    window.__ultimaSerieSalva = null;
                    window.__ultimoPlantaoSalvo = {
                        id: idAtualizado,
                        data,
                        horaInicio,
                        tempoPlantao: Number(tempoPlantao),
                        local,
                        observacoes,
                        valorHora: Number(valorHoraFinal)
                    };
                    plantaoEditandoId = null;
                    
                    exibirPopupSucesso("Plantão atualizado com sucesso!", 1);
                    await sincronizarDadosAposSalvar();
                } else {
                    // Modo criação - verifica recorrência
                    if (recorrenteCheck) {
                        if (!window.Recurrence || !window.RecurrenceService) {
                            mostrarErro('Módulo de recorrência não carregado. Recarregue a página e tente novamente.');
                            return;
                        }

                        const regra = obterRegraRecorrenciaFormulario();
                        const validacaoRegra = window.Recurrence.validarRegra(regra);
                        if (!validacaoRegra.valido) {
                            mostrarErro(validacaoRegra.erros.join('\n'));
                            return;
                        }

                        const localOption = document.getElementById('local').selectedOptions[0];
                        const vhFdsRaw = localOption ? localOption.dataset.valorHoraFimSemana : null;
                        const valorHoraFimSemana = (vhFdsRaw !== undefined && vhFdsRaw !== null && vhFdsRaw !== '')
                            ? Number(vhFdsRaw)
                            : null;

                        const dadosSerie = {
                            horaInicio: horaInicio,
                            tempoPlantao: Number(tempoPlantao),
                            local: local,
                            valorHora: Number(valorHoraFinal),
                            valorCheio: valorCheioCheck && valorCheio ? Number(valorCheio) : null,
                            valorBonus: bonusCheck && valorBonus ? Number(valorBonus) : null,
                            valorHoraFimSemana: valorHoraFimSemana,
                            observacoes: observacoes
                        };

                        const resultado = await window.RecurrenceService.criarSerieRecorrente(db, {
                            userId: user.uid,
                            dadosSerie: dadosSerie,
                            regra: regra,
                            montarOcorrencia: montarDadosOcorrencia,
                            serverTimestamp: function () {
                                return firebase.firestore.FieldValue.serverTimestamp();
                            }
                        });

                        const plantoesCriados = resultado.datas.length;
                        if (!plantoesCriados) {
                            mostrarErro('Nenhuma ocorrência pôde ser criada para o período informado. Verifique a data inicial e a data limite.');
                            return;
                        }

                        const ocorrenciasSerie = resultado.datas.map(function (dataOcorrencia) {
                            return {
                                id: window.Recurrence.idOcorrencia(resultado.serieId, dataOcorrencia),
                                data: dataOcorrencia,
                                ocorrenciaData: dataOcorrencia,
                                serieId: resultado.serieId,
                                horaInicio: dadosSerie.horaInicio,
                                tempoPlantao: dadosSerie.tempoPlantao,
                                local: dadosSerie.local,
                                observacoes: dadosSerie.observacoes,
                                valorHora: dadosSerie.valorHora
                            };
                        });

                        window.__ultimoPlantaoSalvo = ocorrenciasSerie.find(function (ocorrencia) {
                            return ocorrencia.data === data;
                        }) || ocorrenciasSerie[0];
                        window.__ultimaSerieSalva = {
                            serieId: resultado.serieId,
                            ocorrencias: ocorrenciasSerie
                        };

                        console.log(`${plantoesCriados} plantões recorrentes cadastrados!`);
                        exibirPopupSucesso(`${plantoesCriados} plantões recorrentes cadastrados com sucesso!`, plantoesCriados);
                        await sincronizarDadosAposSalvar();

                        // Adiciona ano do plantão ao resumo financeiro
                        const anoPlantao = Number(data.split('-')[0]);
                        adicionarAnoAoResumo(anoPlantao);
                    } else {
                        // Plantão único
                        const plantao = {
                            data,
                            horaInicio,
                            tempoPlantao,
                            local,
                            valorHora: valorHoraFinal,
                            valorCheio: valorCheioCheck && valorCheio ? Number(valorCheio) : null,
                            valorBonus: bonusCheck && valorBonus ? Number(valorBonus) : null,
                            valorTotal,
                            observacoes,
                            userId: user.uid
                        };

                        const docRef = await db.collection("plantoes").add(plantao);
                        console.log("Plantão cadastrado com sucesso!");
                        window.__ultimaSerieSalva = null;
                        window.__ultimoPlantaoSalvo = {
                            id: docRef.id,
                            data,
                            horaInicio,
                            tempoPlantao: Number(tempoPlantao),
                            local,
                            observacoes,
                            valorHora: Number(valorHoraFinal)
                        };
                        exibirPopupSucesso("Plantão cadastrado com sucesso!", 1);
                        await sincronizarDadosAposSalvar();
                        
                        // Adiciona ano do plantão ao resumo financeiro
                        const anoPlantao = Number(data.split('-')[0]);
                        adicionarAnoAoResumo(anoPlantao);
                    }
                }                // Limpa os campos do formulário
                this.reset();
                document.getElementById('valorCheioGroup').style.display = 'none';
                document.getElementById('bonusGroup').style.display = 'none';
                document.getElementById('recorrenciaGroup').style.display = 'none';
                document.getElementById('valorHora').disabled = false;
                atualizarOpcoesTerminoRecorrencia();
                const info = document.getElementById('recorrencia-info');
                if (info) info.remove();

            } catch (error) {
                console.error("Erro ao salvar plantão: ", error);
                if (error && (error.code === 'SEM_OCORRENCIAS' || error.code === 'REGRA_INVALIDA')) {
                    alert(error.message);
                } else {
                    alert("Erro ao salvar plantão. Tente novamente.");
                }
            }
        });

        // Função para exibir popup de sucesso
        function exibirPopupSucesso(mensagem, quantidade) {
            const confirmacao = `
                <div class="popup-content" style="text-align: center;">
                    <p>${mensagem}</p>
                    ${quantidade > 1 ? `<p style="color: #666; font-size: 14px;">Você pode ver todos os plantões no calendário</p>` : ''}
                    <div class="popup-actions">
                        ${window.__ultimoPlantaoSalvo ? `
                            <button class="popup-btn popup-btn-calendario" onclick="adicionarUltimoPlantaoAoCalendario()">📅 ${quantidade > 1 ? 'Adicionar este plantão' : 'Adicionar ao calendário'}</button>
                        ` : ''}
                        ${window.__ultimaSerieSalva ? `
                            <button class="popup-btn popup-btn-calendario" onclick="adicionarUltimaSerieAoCalendario()">📅 Adicionar série ao calendário</button>
                        ` : ''}
                        <button class="popup-btn" onclick="fecharPopup(); mostrarSecao('cadastro');">Novo Plantão</button>
                        <button class="popup-btn" onclick="fecharPopup(); mostrarSecao('calendario');">Ver Calendário</button>
                        <button class="popup-btn" onclick="fecharPopup(); mostrarSecao('inicio');">Início</button>
                    </div>
                </div>
            `;
            const modal = document.createElement('div');
            modal.style.position = 'fixed';
            modal.style.top = '50%';
            modal.style.left = '50%';
            modal.style.transform = 'translate(-50%, -50%)';
            modal.style.background = 'white';
            modal.style.padding = '20px';
            modal.style.borderRadius = '8px';
            modal.style.boxShadow = '0 0 10px rgba(0,0,0,0.1)';
            modal.style.zIndex = '9999';
            modal.innerHTML = confirmacao;
            modal.style.width = 'calc(100vw - 40px)';
            modal.style.maxWidth = '520px';
            modal.id = 'popupModal';
            
            // Adiciona backdrop e fecha ao clicar fora
            const backdrop = document.createElement('div');
            backdrop.id = 'popupBackdrop';
            backdrop.style.position = 'fixed';
            backdrop.style.top = '0';
            backdrop.style.left = '0';
            backdrop.style.width = '100%';
            backdrop.style.height = '100%';
            backdrop.style.background = 'rgba(0,0,0,0.5)';
            backdrop.style.zIndex = '9998';
            backdrop.onclick = fecharPopup;
            document.body.appendChild(backdrop);
            document.body.appendChild(modal);
        }

        // Detecta se é dispositivo móvel
        window.isMobileDevice = function() {
            return /Mobi|Android/i.test(navigator.userAgent) || (window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
        };

        function gerarConteudoICS(lista, opcoes) {
            if (!window.ICS) {
                throw new Error('Módulo de calendário indisponível. Recarregue a página.');
            }

            const conteudo = window.ICS.gerarCalendarioICS(lista, Object.assign({
                nomeCalendario: 'MyShift - Plantões'
            }, opcoes || {}));

            if (!conteudo || conteudo.indexOf('BEGIN:VEVENT') === -1) {
                throw new Error('Nenhuma ocorrência válida para exportar.');
            }

            return conteudo;
        }

        async function compartilharOuBaixarICS(nomeArquivo, conteudo) {
            const tipo = 'text/calendar;charset=utf-8';
            let arquivo = null;

            try {
                arquivo = new File([new Blob([conteudo], { type: tipo })], nomeArquivo, { type: tipo });
            } catch (erro) {
                arquivo = null;
            }

            if (arquivo && navigator.share && navigator.canShare) {
                try {
                    if (navigator.canShare({ files: [arquivo] })) {
                        await navigator.share({
                            files: [arquivo],
                            title: 'Adicionar plantão ao calendário'
                        });
                        return 'shared';
                    }
                } catch (erro) {
                    if (erro && erro.name === 'AbortError') return 'cancelled';
                    console.warn('Compartilhamento do arquivo ICS indisponível:', erro);
                }
            }

            window.Utils.baixarArquivo(nomeArquivo, conteudo, tipo);
            return 'downloaded';
        }

        async function exportarICS(lista, nomeArquivo, opcoes) {
            try {
                const conteudo = gerarConteudoICS(lista, opcoes);
                await compartilharOuBaixarICS(nomeArquivo, conteudo);
            } catch (erro) {
                console.error('Erro ao gerar arquivo do calendário:', erro);
                alert('Não foi possível gerar o arquivo do calendário. O plantão continua salvo no MyShift.');
            }
        }

        async function adicionarPlantaoAoCalendario(plantaoId) {
            try {
                const user = firebase.auth().currentUser;
                if (!user) {
                    alert('Usuário não autenticado!');
                    return;
                }

                const doc = await db.collection('plantoes').doc(plantaoId).get();
                if (!doc.exists) {
                    alert('Plantão não encontrado!');
                    return;
                }

                const plantao = doc.data();
                if (plantao.userId !== user.uid) {
                    alert('Você não pode adicionar este plantão ao calendário.');
                    return;
                }

                await exportarICS(
                    [Object.assign({ id: doc.id }, plantao)],
                    window.ICS.nomeArquivoICS(Object.assign({ id: doc.id }, plantao))
                );
            } catch (erro) {
                console.error('Erro ao adicionar plantão ao calendário:', erro);
                alert('Não foi possível adicionar o plantão ao calendário.');
            }
        }

        async function carregarOcorrenciasDaSerie(serieId, dataMinima) {
            const user = firebase.auth().currentUser;
            if (!user) throw new Error('Usuário não autenticado');

            const snapshot = await db.collection('plantoes').where('userId', '==', user.uid).get();
            const lista = [];

            snapshot.forEach(function (doc) {
                const plantao = doc.data();
                if (plantao.serieId !== serieId) return;

                const dataOcorrencia = plantao.ocorrenciaData || plantao.data;
                if (!dataOcorrencia) return;
                if (dataMinima && dataOcorrencia < dataMinima) return;

                lista.push(Object.assign({ id: doc.id }, plantao));
            });

            lista.sort(function (a, b) {
                return String(a.data || a.ocorrenciaData).localeCompare(String(b.data || b.ocorrenciaData));
            });

            return lista.slice(0, 200);
        }

        async function adicionarSerieAoCalendario(serieId, dataMinima) {
            try {
                if (!window.ICS) {
                    alert('Módulo de calendário indisponível. Recarregue a página.');
                    return;
                }

                const lista = await carregarOcorrenciasDaSerie(serieId, dataMinima);
                if (!lista.length) {
                    alert('Nenhuma ocorrência disponível para adicionar ao calendário.');
                    return;
                }

                await exportarICS(
                    lista,
                    window.ICS.nomeArquivoICS(lista[0], 'serie'),
                    { nomeCalendario: 'MyShift - Série de Plantões' }
                );
            } catch (erro) {
                console.error('Erro ao adicionar série ao calendário:', erro);
                alert('Não foi possível adicionar a série ao calendário.');
            }
        }

        window.adicionarUltimoPlantaoAoCalendario = function() {
            const plantao = window.__ultimoPlantaoSalvo;
            if (!window.ICS) {
                alert('Módulo de calendário indisponível. Recarregue a página.');
                return;
            }
            if (!plantao) {
                alert('Nenhum plantão encontrado para adicionar.');
                return;
            }
            void exportarICS([plantao], window.ICS.nomeArquivoICS(plantao));
        };

        window.adicionarUltimaSerieAoCalendario = function() {
            const serie = window.__ultimaSerieSalva;
            if (!window.ICS) {
                alert('Módulo de calendário indisponível. Recarregue a página.');
                return;
            }
            if (!serie || !serie.ocorrencias || !serie.ocorrencias.length) {
                alert('Nenhuma ocorrência encontrada para adicionar.');
                return;
            }
            void exportarICS(
                serie.ocorrencias.slice(0, 200),
                window.ICS.nomeArquivoICS(serie.ocorrencias[0], 'serie'),
                { nomeCalendario: 'MyShift - Série de Plantões' }
            );
        };

        // Formata datas para Google Calendar (UTC)
        function formatGoogleDates(plantao) {
            const start = new Date(`${plantao.data}T${plantao.horaInicio}`);
            const end = new Date(start.getTime() + window.Utils.numero(plantao.tempoPlantao) * 60 * 60 * 1000);
            const toGoogle = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
            return { start: toGoogle(start), end: toGoogle(end) };
        }

        // Abre Google Calendar com evento pré-preenchido
        window.adicionarAoCalendarioGoogle = function() {
            const p = window.__ultimoPlantaoSalvo;
            if (!p) { alert('Nenhum plantão encontrado para adicionar.'); return; }
            const { start, end } = formatGoogleDates(p);
            const text = encodeURIComponent(`Plantão - ${p.local}`);
            const details = encodeURIComponent(`Horas: ${window.Utils.numero(p.tempoPlantao)}\nValor/hora: R$ ${window.Utils.numero(p.valorHora)}${p.observacoes ? `\nObs: ${p.observacoes}` : ''}`);
            const location = encodeURIComponent(p.local);
            const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${start}%2F${end}&details=${details}&location=${location}`;
            window.open(url, '_blank');
        };

        // Gera conteúdo ICS para um plantão OU uma lista de plantões (um VEVENT cada)
        function gerarICSConteudo(entrada) {
            const lista = Array.isArray(entrada) ? entrada : [entrada];
            return gerarConteudoICS(lista, { nomeCalendario: 'MyShift - Plantões' });
        }

        // Compatibilidade: gera ICS de um único plantão
        function gerarICS(plantao) {
            return gerarICSConteudo([plantao]);
        }

        // Baixa arquivo .ics
        window.baixarICSPlantao = function() {
            const p = window.__ultimoPlantaoSalvo;
            if (!p) { alert('Nenhum plantão encontrado para adicionar.'); return; }
            void exportarICS([p], window.ICS.nomeArquivoICS(p));
        };

        // Função para fechar o popup
        function fecharPopup() {
            const modal = document.getElementById('popupModal');
            const backdrop = document.getElementById('popupBackdrop');
            if (modal) {
                document.body.removeChild(modal);
            }
            if (backdrop) {
                document.body.removeChild(backdrop);
            }
        }        // Mostrar/ocultar campo de valor cheio e calcular valorHora automaticamente
document.getElementById('valorCheioCheck').addEventListener('change', function() {
    const valorCheioGroup = document.getElementById('valorCheioGroup');
    const valorCheioInput = document.getElementById('valorCheio');
    const valorHoraInput = document.getElementById('valorHora');
    valorCheioGroup.style.display = this.checked ? 'block' : 'none';
    valorCheioInput.required = this.checked;
    valorHoraInput.disabled = this.checked;

    if (this.checked) {
        // Se marcar, limpa o valorHora e espera o usuário preencher o valor cheio
        valorHoraInput.value = '';
    } else {
        valorCheioInput.value = '';
        valorHoraInput.disabled = false;
    }
});

// Mostrar/ocultar campo de bônus
document.getElementById('bonusCheck').addEventListener('change', function() {
    const bonusGroup = document.getElementById('bonusGroup');
    const bonusInput = document.getElementById('valorBonus');
    bonusGroup.style.display = this.checked ? 'block' : 'none';
    bonusInput.required = this.checked;

    if (!this.checked) {
        bonusInput.value = '';
    }
});

// Mostrar/ocultar campo de recorrência
document.getElementById('recorrenteCheck').addEventListener('change', function() {
    const recorrenciaGroup = document.getElementById('recorrenciaGroup');
    recorrenciaGroup.style.display = this.checked ? 'block' : 'none';
    
    if (this.checked) {
        // Adiciona informação sobre recorrência
        if (!document.getElementById('recorrencia-info')) {
            const info = document.createElement('div');
            info.id = 'recorrencia-info';
            info.className = 'recorrencia-info';
            info.innerHTML = '<strong>📅 Plantão Recorrente:</strong> Serão criados múltiplos plantões baseados na configuração escolhida.';
            recorrenciaGroup.appendChild(info);
        }
        atualizarOpcoesTerminoRecorrencia();
        atualizarInfoRecorrencia();
    } else {
        const info = document.getElementById('recorrencia-info');
        if (info) info.remove();
    }
});

// Atualizar informações da recorrência quando mudar tipo ou término
document.getElementById('tipoRecorrencia').addEventListener('change', atualizarInfoRecorrencia);
document.getElementById('dataFim').addEventListener('change', atualizarInfoRecorrencia);

function obterTipoTerminoRecorrencia() {
    const semData = document.getElementById('terminoSemData');
    return semData && semData.checked ? 'sem-data' : 'data';
}

function atualizarOpcoesTerminoRecorrencia() {
    const grupoDataFim = document.getElementById('dataFimGroup');
    if (!grupoDataFim) return;
    grupoDataFim.style.display = obterTipoTerminoRecorrencia() === 'data' ? 'block' : 'none';
}

['terminoComData', 'terminoSemData'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) {
        el.addEventListener('change', function () {
            atualizarOpcoesTerminoRecorrencia();
            atualizarInfoRecorrencia();
        });
    }
});

function atualizarInfoRecorrencia() {
    const info = document.getElementById('recorrencia-info');
    if (!info) return;

    const data = document.getElementById('data').value;
    const tipo = document.getElementById('tipoRecorrencia').value;
    const termino = obterTipoTerminoRecorrencia();
    const dataFim = termino === 'sem-data' ? '' : document.getElementById('dataFim').value;

    if (!data) {
        info.innerHTML = '<strong>📅 Plantão Recorrente:</strong> Selecione uma data primeiro.';
        return;
    }

    const [anoI, mesI, diaI] = data.split('-').map(Number);
    const dataInicial = new Date(anoI, mesI - 1, diaI); // horário local (evita fuso)
    const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const posicoes = ['', '1ª', '2ª', '3ª', '4ª', '5ª'];
    let texto = '<strong>📅 Plantão Recorrente:</strong> ';

    if (tipo === 'semanal') {
        texto += `Toda ${diasSemana[dataInicial.getDay()]}`;
    } else if (tipo === 'quinzenal') {
        texto += `Toda ${diasSemana[dataInicial.getDay()]} (semana sim, semana não)`;
    } else if (tipo === 'mensal') {
        const posicao = window.Utils.obterPosicaoSemanaNoMes(dataInicial);
        texto += `Toda ${posicoes[posicao]} ${diasSemana[dataInicial.getDay()]} do mês`;
    }

    if (termino === 'sem-data') {
        texto += ' <strong>sem data de término</strong>. As ocorrências serão geradas automaticamente em uma janela limitada de antecedência.';
    } else if (!dataFim) {
        texto += ' — informe a data limite.';
    } else {
        const [anoF2, mesF2, diaF2] = dataFim.split('-').map(Number);
        const dataLimite = new Date(anoF2, mesF2 - 1, diaF2);

        if (dataLimite < dataInicial) {
            texto += ' <span style="color:#c62828;">— a data limite deve ser posterior ou igual à data inicial.</span>';
        } else {
            const datasCalculadas = calcularDatasRecorrencia();
            texto += ` até ${window.Utils.formatarDataBR(dataLimite)} (${datasCalculadas.length} plantões previstos na janela atual)`;
        }
    }

    // Adiciona preview das próximas datas
    const datasCalculadas = calcularDatasRecorrencia();
    if (datasCalculadas.length > 0) {
        texto += '<br><small style="color: #888;">Próximas datas: ';
        const proximasDatas = datasCalculadas.slice(0, 3).map(d => window.Utils.formatarDataBR(d));
        texto += proximasDatas.join(', ');
        if (datasCalculadas.length > 3) {
            texto += `, ... (+${datasCalculadas.length - 3} mais)`;
        }
        texto += '</small>';
    }

    info.innerHTML = texto;
}

// Sempre que o valor cheio ou tempo mudar, calcula o valorHora automaticamente se o checkbox estiver marcado
document.getElementById('valorCheio').addEventListener('input', function() {
    const tempo = parseFloat(document.getElementById('tempoPlantao').value);
    const valorCheio = parseFloat(this.value);
    const valorHoraInput = document.getElementById('valorHora');
    if (!isNaN(tempo) && tempo > 0 && !isNaN(valorCheio)) {
        valorHoraInput.value = (valorCheio / tempo).toFixed(2);
    }
});
document.getElementById('tempoPlantao').addEventListener('input', function() {
    const tempo = parseFloat(this.value);
    const valorCheio = parseFloat(document.getElementById('valorCheio').value);
    const valorHoraInput = document.getElementById('valorHora');
    if (document.getElementById('valorCheioCheck').checked && !isNaN(tempo) && tempo > 0 && !isNaN(valorCheio)) {
        valorHoraInput.value = (valorCheio / tempo).toFixed(2);
    }
});

// adiciona esta função no mesmo <script> (logo após mostrarSecao ou onde ficar melhor)
function atualizarLabelResumo() {
    const el = document.getElementById('mesResumoLabel');
    if (el) el.innerHTML = window.Utils.escaparHtml(`${MESES_PT[resumoMes - 1]} ${resumoAno}`);
}

function navegarResumo(delta) {
    resumoMes += delta;
    if (resumoMes > 12) {
        resumoMes = 1;
        resumoAno++;
    } else if (resumoMes < 1) {
        resumoMes = 12;
        resumoAno--;
    }
    atualizarLabelResumo();
    filtrarResumo();
}

function setResumoDefaults() {
    const now = new Date();
    resumoMes = now.getMonth() + 1;
    resumoAno = now.getFullYear();
    atualizarLabelResumo();

    // Pré-seleciona o ano atual no select do Consolidado
    const anoSelect = document.getElementById('anoConsolidado');
    if (anoSelect) {
        const ano = String(resumoAno);
        const exists = Array.from(anoSelect.options).some(opt => opt.value === ano);
        if (!exists) {
            const opt = document.createElement('option');
            opt.value = ano;
            opt.text = ano;
            anoSelect.appendChild(opt);
        }
        anoSelect.value = ano;
    }
}

/* --- Adicionado: função para atualizar o resumo total --- */
function atualizarResumoTotal(resumoPorLocal) {
    let totalHoras = 0;
    let totalValor = 0;

    Object.keys(resumoPorLocal).forEach(local => {
        totalHoras += resumoPorLocal[local].horas;
        totalValor += resumoPorLocal[local].valor;
    });

    document.getElementById('totalHoras').textContent = totalHoras;
    document.getElementById('totalValor').textContent = totalValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
}

/* --- Modificação da função abrirPopupResumo --- */
async function abrirPopupResumo(plantaoId) {
    try {
        const doc = await db.collection("plantoes").doc(plantaoId).get();
        const plantao = doc.data();

        if (!plantao) {
            alert("Plantão não encontrado!");
            return;
        }

        const user = firebase.auth().currentUser;
        const isContador = user.email === 'contador@contador.com';
        const esc = window.Utils.escaparHtml;

        const confirmacao = `
            <div style="text-align: center;">
                <p><strong>Data:</strong> ${esc(plantao.data.split('-').reverse().join('/'))}</p>
                <p><strong>Local:</strong> ${esc(plantao.local)}</p>
                <p><strong>Valor por Hora:</strong> ${window.Utils.toBRL(plantao.valorHora)}</p>
                <p><strong>Valor Total:</strong> ${window.Utils.toBRL(plantao.valorTotal)}</p>
                <p><strong>Observações:</strong> ${esc(plantao.observacoes || 'Nenhuma')}</p>
                ${!isContador ? `<button class="popup-btn popup-btn-calendario" onclick="adicionarPlantaoAoCalendario('${plantaoId}')">📅 Adicionar ao calendário</button>
                ${plantao.serieId ? `<button class="popup-btn popup-btn-calendario" onclick="adicionarSerieAoCalendario('${plantao.serieId}', '${plantao.ocorrenciaData || plantao.data}')">📅 Adicionar série ao calendário</button>` : ''}
                <button onclick="editarPlantao('${plantaoId}', 'resumo')">✏️ Editar</button>
                <button onclick="excluirPlantao('${plantaoId}')">🗑️ Excluir</button>` : ''}
                <button onclick="fecharPopup()">Cancelar</button>
            </div>
        `;

        const modal = document.createElement('div');
        modal.style.position = 'fixed';
        modal.style.top = '50%';
        modal.style.left = '50%';
        modal.style.transform = 'translate(-50%, -50%)';
        modal.style.background = 'white';
        modal.style.padding = '20px';
        modal.style.borderRadius = '8px';
        modal.style.boxShadow = '0 0 10px rgba(0,0,0,0.1)';
        modal.style.zIndex = '9999'; // Garante que o modal fique acima de outros elementos
        modal.innerHTML = confirmacao;

        modal.id = 'popupModal'; // Adiciona um ID ao modal para facilitar a manipulação
        document.body.appendChild(modal);
    } catch (error) {
        console.error("Erro ao buscar plantão:", error);
        alert("Erro ao buscar informações do plantão.");
    }
}

/* --- Exclusão de plantões (único, somente esta ocorrência ou esta e as futuras) --- */
function mostrarModalExclusaoSerie(plantaoId) {
    fecharPopup();

    const confirmacao = `
        <div class="popup-content" style="text-align: center;">
            <p style="font-size: 18px; margin-bottom: 8px;">Este plantão faz parte de uma série recorrente.</p>
            <p style="color: #666; font-size: 14px; margin-bottom: 20px;">O que deseja excluir?</p>
            <div class="popup-actions" style="grid-template-columns: 1fr; gap: 10px;">
                <button class="popup-btn" onclick="excluirOcorrenciaIndividual('${plantaoId}')">Somente este evento</button>
                <button class="popup-btn" onclick="excluirOcorrenciaEFuturas('${plantaoId}')">Este evento e os futuros</button>
                <button class="popup-btn" onclick="fecharPopup()">Cancelar</button>
            </div>
        </div>
    `;

    const modal = document.createElement('div');
    modal.style.position = 'fixed';
    modal.style.top = '50%';
    modal.style.left = '50%';
    modal.style.transform = 'translate(-50%, -50%)';
    modal.style.background = 'white';
    modal.style.padding = '20px';
    modal.style.borderRadius = '8px';
    modal.style.boxShadow = '0 0 10px rgba(0,0,0,0.1)';
    modal.style.zIndex = '9999';
    modal.style.width = 'calc(100vw - 40px)';
    modal.style.maxWidth = '420px';
    modal.innerHTML = confirmacao;
    modal.id = 'popupModal';

    const backdrop = document.createElement('div');
    backdrop.id = 'popupBackdrop';
    backdrop.style.position = 'fixed';
    backdrop.style.top = '0';
    backdrop.style.left = '0';
    backdrop.style.width = '100%';
    backdrop.style.height = '100%';
    backdrop.style.background = 'rgba(0,0,0,0.5)';
    backdrop.style.zIndex = '9998';
    backdrop.onclick = fecharPopup;
    document.body.appendChild(backdrop);
    document.body.appendChild(modal);
}

function obterSecaoParaRetornoExclusao() {
    const calendario = document.getElementById('calendario');
    if (calendario && calendario.style.display !== 'none') return 'calendario';

    const resumo = document.getElementById('resumo');
    if (resumo && resumo.style.display !== 'none') return 'resumo';

    return 'inicio';
}

async function finalizarExclusaoPlantao() {
    const secaoRetorno = obterSecaoParaRetornoExclusao();
    await sincronizarDadosAposSalvar();
    fecharPopup();
    mostrarSecao(secaoRetorno);
}

function mensagemErroExclusao(error) {
    if (error && error.code === 'SEM_PERMISSAO') return 'Você não pode excluir este plantão.';
    if (error && error.code === 'NAO_ENCONTRADO') return 'Plantão não encontrado.';
    if (error && error.code === 'SERIE_NAO_ENCONTRADA') return 'A recorrência deste plantão não foi encontrada.';
    return 'Erro ao excluir plantão. Tente novamente.';
}

async function excluirPlantao(plantaoId) {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            alert('Usuário não autenticado!');
            return;
        }

        const doc = await db.collection("plantoes").doc(plantaoId).get();
        if (!doc.exists) {
            alert('Plantão não encontrado!');
            return;
        }

        const plantao = doc.data();
        if (plantao.userId !== user.uid) {
            alert('Você não pode excluir este plantão.');
            return;
        }

        if (plantao.serieId) {
            const serieDoc = await db.collection('recorrencias').doc(plantao.serieId).get();
            if (serieDoc.exists && serieDoc.data().userId === user.uid) {
                mostrarModalExclusaoSerie(plantaoId);
                return;
            }
        }

        // Plantão único (ou ocorrência legada sem vínculo de série):
        // mantém o comportamento atual.
        const confirmacao = confirm("Tem certeza que deseja excluir este plantão?");
        if (!confirmacao) return;

        await db.collection("plantoes").doc(plantaoId).delete();
        await finalizarExclusaoPlantao();
    } catch (error) {
        console.error("Erro ao excluir plantão:", error);
        alert(mensagemErroExclusao(error));
    }
}

async function excluirOcorrenciaIndividual(plantaoId) {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            alert('Usuário não autenticado!');
            return;
        }
        if (!window.RecurrenceService) {
            alert('Módulo de recorrência indisponível. Recarregue a página.');
            return;
        }

        await window.RecurrenceService.excluirSomenteOcorrencia(db, {
            plantaoId: plantaoId,
            userId: user.uid,
            serverTimestamp: function () {
                return firebase.firestore.FieldValue.serverTimestamp();
            }
        });

        await finalizarExclusaoPlantao();
    } catch (error) {
        console.error('Erro ao excluir ocorrência:', error);
        alert(mensagemErroExclusao(error));
    }
}

async function excluirOcorrenciaEFuturas(plantaoId) {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            alert('Usuário não autenticado!');
            return;
        }
        if (!window.RecurrenceService) {
            alert('Módulo de recorrência indisponível. Recarregue a página.');
            return;
        }

        await window.RecurrenceService.excluirOcorrenciaEFuturas(db, {
            plantaoId: plantaoId,
            userId: user.uid,
            serverTimestamp: function () {
                return firebase.firestore.FieldValue.serverTimestamp();
            }
        });

        await finalizarExclusaoPlantao();
    } catch (error) {
        console.error('Erro ao excluir ocorrências futuras:', error);
        alert(mensagemErroExclusao(error));
    }
}

/* --- Função para Carregar Consolidado Anual --- */
async function carregarConsolidado() {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            alert('Você precisa estar logado.');
            return;
        }

        const anoSelect = document.getElementById('anoConsolidado');
        const ano = anoSelect ? anoSelect.value : new Date().getFullYear().toString();
        
        const snapshot = await db.collection("plantoes").where("userId", "==", user.uid).get();
        const plantoes = [];
        const meses = {};
        const unidades = {};
        
        // Processar plantões do ano selecionado
        snapshot.forEach(doc => {
            const p = doc.data();
            if (p.data && p.data.startsWith(ano)) {
                plantoes.push(p);
                
                const mesStr = p.data.substring(5, 7);
                const mes = parseInt(mesStr);
                const local = p.local || 'Sem local';
                const horas = window.Utils.numero(p.tempoPlantao);
                const valorTotal = p.valorTotal != null ? window.Utils.numero(p.valorTotal) : 0;
                
                // Agregação por mês
                if (!meses[mes]) {
                    meses[mes] = { plantoes: 0, horas: 0, valor: 0 };
                }
                meses[mes].plantoes++;
                meses[mes].horas += horas;
                meses[mes].valor += valorTotal;
                
                // Agregação por unidade
                if (!unidades[local]) {
                    unidades[local] = { plantoes: 0, horas: 0, valor: 0 };
                }
                unidades[local].plantoes++;
                unidades[local].horas += horas;
                unidades[local].valor += valorTotal;
            }
        });
        
        // Calcular totais
        let totalHoras = 0, totalValor = 0, totalPlantoes = 0;
        Object.values(meses).forEach(m => {
            totalHoras += m.horas;
            totalValor += m.valor;
            totalPlantoes += m.plantoes;
        });
        
        const mediaHora = totalHoras > 0 ? (totalValor / totalHoras).toFixed(2) : '0.00';

        // Guarda dados do ano atual para exportação (CSV/PDF)
        window.__consolidadoAtual = { ano, meses, unidades, totalHoras, totalValor, totalPlantoes, mediaHora };

        // Atualizar resumo total
        document.getElementById('consolidadoTotalHoras').textContent = totalHoras.toFixed(1);
        document.getElementById('consolidadoTotalValor').textContent = totalValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
        document.getElementById('consolidadoMediaHora').textContent = mediaHora;
        document.getElementById('consolidadoPlantoes').textContent = totalPlantoes;
        
        // Renderizar tabela de unidades
        renderizarTabelaUnidades(unidades);
        
        // Renderizar tabela de meses
        renderizarTabelaMeses(meses);
        
        // Renderizar gráficos
        renderizarGraficos(meses, unidades);
        
    } catch (erro) {
        console.error('Erro ao carregar consolidado:', erro);
        alert('Erro ao carregar consolidado.');
    }
}

function renderizarTabelaUnidades(unidades) {
    const tbody = document.getElementById('consolidadoTabelaCorpo');
    let html = '';
    
    Object.keys(unidades).sort().forEach(unidade => {
        const u = unidades[unidade];
        const mediaHora = u.horas > 0 ? (u.valor / u.horas).toFixed(2) : '0.00';
        html += `
            <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 12px; text-align: left;">${window.Utils.escaparHtml(unidade)}</td>
                <td style="padding: 12px; text-align: center;">${u.plantoes}</td>
                <td style="padding: 12px; text-align: center;">${u.horas.toFixed(1)}</td>
                <td style="padding: 12px; text-align: right;">R$ ${u.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                <td style="padding: 12px; text-align: right;">R$ ${mediaHora}</td>
            </tr>
        `;
    });
    
    if (html === '') {
        html = '<tr><td colspan="5" style="padding: 20px; text-align: center; color: #999;">Nenhum dado</td></tr>';
    }
    
    tbody.innerHTML = html;
}

function renderizarTabelaMeses(meses) {
    const tbody = document.getElementById('consolidadoTabelaMeses');
    const mesesNomes = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    let html = '';
    
    for (let mes = 1; mes <= 12; mes++) {
        if (meses[mes]) {
            const m = meses[mes];
            html += `
                <tr style="border-bottom: 1px solid #eee;">
                    <td style="padding: 12px; text-align: left;">${mesesNomes[mes]}</td>
                    <td style="padding: 12px; text-align: center;">${m.plantoes}</td>
                    <td style="padding: 12px; text-align: center;">${m.horas.toFixed(1)}</td>
                    <td style="padding: 12px; text-align: right;">R$ ${m.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                </tr>
            `;
        }
    }
    
    if (html === '') {
        html = '<tr><td colspan="4" style="padding: 20px; text-align: center; color: #999;">Nenhum dado</td></tr>';
    }
    
    tbody.innerHTML = html;
}

function renderizarGraficos(meses, unidades) {
    // Gráfico de evolução mensal
    const mesesLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const mesesData = [];
    for (let i = 1; i <= 12; i++) {
        mesesData.push(meses[i] ? meses[i].valor : 0);
    }
    
    const ctxEvolucao = document.getElementById('chartEvolucao');
    if (window.chartEvolucaoInstance) {
        window.chartEvolucaoInstance.destroy();
    }
    window.chartEvolucaoInstance = new Chart(ctxEvolucao, {
        type: 'line',
        data: {
            labels: mesesLabels,
            datasets: [{
                label: 'Valor Mensal (R$)',
                data: mesesData,
                borderColor: '#4CAF50',
                backgroundColor: 'rgba(76, 175, 80, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { display: true }
            },
            scales: {
                y: { beginAtZero: true }
            }
        }
    });
    
    // Gráfico de unidades (pie chart - valor)
    const unidadesLabels = Object.keys(unidades).sort();
    const unidadesData = unidadesLabels.map(u => unidades[u].valor);
    
    const ctxUnidades = document.getElementById('chartUnidades');
    if (window.chartUnidadesInstance) {
        window.chartUnidadesInstance.destroy();
    }
    window.chartUnidadesInstance = new Chart(ctxUnidades, {
        type: 'doughnut',
        data: {
            labels: unidadesLabels,
            datasets: [{
                data: unidadesData,
                backgroundColor: ['#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
    
    // Gráfico de horas por unidade (bar chart)
    const horasData = unidadesLabels.map(u => unidades[u].horas);
    
    const ctxHoras = document.getElementById('chartHoras');
    if (window.chartHorasInstance) {
        window.chartHorasInstance.destroy();
    }
    window.chartHorasInstance = new Chart(ctxHoras, {
        type: 'bar',
        data: {
            labels: unidadesLabels,
            datasets: [{
                label: 'Horas Trabalhadas',
                data: horasData,
                backgroundColor: '#2196F3'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            indexAxis: 'y',
            plugins: {
                legend: { display: false }
            }
        }
    });
}
    

        function isMobileDevice() {
            return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        }

        function ajustarCalendarioMobile() {
            if (!isMobileDevice()) return;
            
            try {
                // Em dispositivos móveis, força altura automática sem barras de rolagem
                $('#calendar').fullCalendar('option', 'height', 'auto');
                $('#calendar').fullCalendar('option', 'aspectRatio', 1.1);
                $('#calendar').fullCalendar('render');
                
                // Remove qualquer overflow dos containers do FullCalendar
                $('.fc-view-container, .fc-view, .fc-month-view').css({
                    'overflow': 'visible',
                    'height': 'auto'
                });
            } catch (e) {
                console.warn('Não foi possível ajustar calendário mobile:', e);
            }
        }

        // Aguarda orientação e redimensionamento
        window.addEventListener('orientationchange', function(){ 
            setTimeout(ajustarCalendarioMobile, 600); 
        });
        
        window.addEventListener('resize', function(){ 
            setTimeout(ajustarCalendarioMobile, 300); 
        });

        // Executa após carregamento completo do calendário
        $(document).ready(function(){
            setTimeout(ajustarCalendarioMobile, 800);
        });
        
        // Função para cadastrar plantão com data pré-preenchida
        function cadastrarPlantaoComData(data) {
            // Fecha o popup
            fecharPopup();
            
            // Limpa o formulário
            document.getElementById('plantaoForm').reset();
            
            // Preenche o campo de data
            document.getElementById('data').value = data;
            
            // Reseta variáveis de edição
            plantaoEditandoId = null;
            
            // Atualiza o título
            document.querySelector('#cadastro h2').textContent = 'Cadastrar Novo Plantão';
            
            // Reabilita recorrência
            document.getElementById('recorrenteCheck').disabled = false;
            
            // Navega para a seção de cadastro
            mostrarSecao('cadastro');
        }
        
        /* ==================== EXPORTAÇÃO (CSV / PDF / ICS) ==================== */

        // Exibe/oculta o menu de exportação
        window.toggleExportMenu = function(id) {
            const menu = document.getElementById(id);
            if (!menu) return;
            const aberto = menu.classList.contains('show');
            document.querySelectorAll('.export-menu.show').forEach(m => m.classList.remove('show'));
            if (!aberto) menu.classList.add('show');
        };
        document.addEventListener('click', function(e) {
            if (!e.target.closest('.export-dropdown')) {
                document.querySelectorAll('.export-menu.show').forEach(m => m.classList.remove('show'));
            }
        });

        // Formata número para CSV pt-BR (vírgula decimal)
        function csvNumero(n, casas) {
            const c = (casas === undefined) ? 2 : casas;
            return window.Utils.numero(n).toFixed(c).replace('.', ',');
        }

        // Impressão (PDF) isolando a seção ativa
        function imprimirSecao(id, titulo, periodo) {
            const secao = document.getElementById(id);
            if (!secao) return;
            const header = document.createElement('div');
            header.className = 'print-header';
            header.innerHTML = `<h1>${window.Utils.escaparHtml(titulo)}</h1><p>${window.Utils.escaparHtml(periodo || '')}</p>`;
            secao.insertBefore(header, secao.firstChild);
            document.body.classList.add('printing');
            document.body.setAttribute('data-print', id);
            const limpar = () => {
                document.body.classList.remove('printing');
                document.body.removeAttribute('data-print');
                if (header.parentNode) header.parentNode.removeChild(header);
                window.removeEventListener('afterprint', limpar);
            };
            window.addEventListener('afterprint', limpar);
            window.print();
            setTimeout(limpar, 1500);
        }

        // --- Resumo: CSV por unidade ---
        window.exportarResumoCSV = function() {
            const dados = window.__resumoAtual;
            if (!dados) { alert('Carregue o resumo antes de exportar.'); return; }
            const linhas = [];
            linhas.push('Unidade;Plantões;Horas;Valor/Hora Médio;Valor Total');
            let totPlant = 0, totHoras = 0, totValor = 0;
            Object.keys(dados.resumoPorLocal).sort().forEach(local => {
                const r = dados.resumoPorLocal[local];
                const media = r.horas > 0 ? (r.valor / r.horas) : 0;
                linhas.push(`${local};${r.plantoes.length};${csvNumero(r.horas, 1)};${csvNumero(media)};${csvNumero(r.valor)}`);
                totPlant += r.plantoes.length;
                totHoras += r.horas;
                totValor += r.valor;
            });
            const mediaGeral = totHoras > 0 ? (totValor / totHoras) : 0;
            linhas.push(`TOTAL;${totPlant};${csvNumero(totHoras, 1)};${csvNumero(mediaGeral)};${csvNumero(totValor)}`);
            const csv = '\uFEFF' + linhas.join('\r\n');
            const nome = `resumo_${dados.ano}-${String(dados.mes).padStart(2, '0')}.csv`;
            window.Utils.baixarArquivo(nome, csv, 'text/csv;charset=utf-8');
        };

        // --- Resumo: ICS do mês (todos os plantões do filtro) ---
        window.exportarResumoICS = function() {
            const dados = window.__resumoAtual;
            if (!dados) { alert('Carregue o resumo antes de exportar.'); return; }
            const lista = [];
            Object.keys(dados.resumoPorLocal).forEach(local => {
                dados.resumoPorLocal[local].plantoes.forEach(p => lista.push(p));
            });
            if (lista.length === 0) { alert('Nenhum plantão para exportar no período.'); return; }
            const ics = gerarICSConteudo(lista);
            const nome = `plantoes_${dados.ano}-${String(dados.mes).padStart(2, '0')}.ics`;
            window.Utils.baixarArquivo(nome, ics, 'text/calendar;charset=utf-8');
        };

        // --- Resumo: PDF via window.print ---
        window.exportarResumoPDF = function() {
            const dados = window.__resumoAtual;
            const periodo = dados ? `${String(dados.mes).padStart(2, '0')}/${dados.ano}` : '';
            imprimirSecao('resumo', 'Resumo Financeiro Mensal', periodo);
        };

        // --- Resumo: copiar a linha do mês exibido para o Excel (colunas separadas por TAB) ---
        // Ordem das colunas exigida pelo arquivo do Excel: safra + unidades
        const COLUNAS_COPIA_RESUMO = [
            'Consultas',
            'Beneficência Portuguesa SC',
            'Intermedica Diadema',
            'H. São Cristovão da Gama',
            'H. São Cristovão'
        ];

        // Normaliza nomes de unidade (acentos, caixa, pontuação, abreviações) para comparação
        function normalizarNomeUnidade(nome) {
            return String(nome || '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .replace(/christovao/g, 'cristovao')
                .replace(/[^a-z0-9\s]/g, ' ')
                .replace(/\bh\b/g, 'hospital')
                .replace(/\s+/g, ' ')
                .trim();
        }

        // Pontua a aderência entre a coluna pedida e uma unidade existente no resumo
        function pontuarUnidade(colunaNorm, unidadeNorm) {
            const tokensUnidade = unidadeNorm.split(' ');
            let comuns = 0;
            let ausentes = 0;
            colunaNorm.split(' ').forEach(token => {
                if (tokensUnidade.indexOf(token) !== -1) comuns++;
                else ausentes++;
            });
            return comuns - ausentes;
        }

        // Mapeia cada coluna para a unidade exibida na tela (sem reaproveitar a mesma unidade)
        function mapearColunasParaUnidades(resumoPorLocal) {
            const unidades = Object.keys(resumoPorLocal || {});
            const candidatos = [];
            COLUNAS_COPIA_RESUMO.forEach((coluna, indiceColuna) => {
                const colunaNorm = normalizarNomeUnidade(coluna);
                unidades.forEach(unidade => {
                    const unidadeNorm = normalizarNomeUnidade(unidade);
                    let pontos;
                    if (unidade === coluna) {
                        pontos = 1000;                                  // nome exato
                    } else if (unidadeNorm === colunaNorm) {
                        pontos = 900;                                   // mesmo nome normalizado
                    } else if (unidadeNorm.indexOf(colunaNorm) === 0) {
                        pontos = 800;                                   // abreviação ("H. ..." -> "Hospital ...")
                    } else {
                        pontos = pontuarUnidade(colunaNorm, unidadeNorm);
                        if (pontos <= 0) return;
                    }
                    candidatos.push({ indiceColuna, unidade, pontos });
                });
            });

            candidatos.sort((a, b) => b.pontos - a.pontos);
            const mapa = {};
            const usadas = new Set();
            candidatos.forEach(c => {
                if (mapa[c.indiceColuna] != null || usadas.has(c.unidade)) return;
                mapa[c.indiceColuna] = c.unidade;
                usadas.add(c.unidade);
            });
            return mapa;
        }

        // Monta a linha do mês vigente: safra (AAAAMM) + valores (pt-BR) separados por TAB
        function montarLinhaMesResumo() {
            const dados = window.__resumoAtual;
            const mapa = mapearColunasParaUnidades(dados.resumoPorLocal);
            const safra = `${dados.ano}${String(dados.mes).padStart(2, '0')}`;
            const valores = COLUNAS_COPIA_RESUMO.map((coluna, indice) => {
                const unidade = mapa[indice];
                const resumo = unidade ? dados.resumoPorLocal[unidade] : null;
                return csvNumero(resumo ? resumo.valor : 0);
            });
            return [safra].concat(valores).join('\t') + '\n';
        }

        // Feedback discreto ao lado do botão (sucesso e erro)
        function feedbackCopiarLinha(mensagem, tipo) {
            const el = document.getElementById('copiarLinhaStatus');
            if (!el) return;
            el.textContent = mensagem;
            el.classList.toggle('erro', tipo === 'erro');
            clearTimeout(el.timeoutCopiar);
            el.timeoutCopiar = setTimeout(() => {
                el.textContent = '';
                el.classList.remove('erro');
            }, 4000);
        }

        // Clipboard API com fallback para navegadores/permissões restritivos
        async function copiarParaAreaTransferencia(texto) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                try {
                    await navigator.clipboard.writeText(texto);
                    return true;
                } catch (erro) {
                    console.warn('Falha na Clipboard API, tentando alternativa:', erro);
                }
            }
            try {
                const area = document.createElement('textarea');
                area.value = texto;
                area.setAttribute('readonly', '');
                area.style.position = 'fixed';
                area.style.top = '-1000px';
                document.body.appendChild(area);
                area.select();
                const copiado = document.execCommand('copy');
                document.body.removeChild(area);
                return copiado;
            } catch (erro) {
                console.error('Erro ao copiar para a área de transferência:', erro);
                return false;
            }
        }

        // Copia apenas a linha do mês exibido na tela Financeiro
        async function copiarLinhaResumo() {
            try {
                const dados = window.__resumoAtual;
                if (!dados || !dados.resumoPorLocal || Object.keys(dados.resumoPorLocal).length === 0) {
                    feedbackCopiarLinha('Nenhum dado para copiar no período exibido.', 'erro');
                    return;
                }
                const copiado = await copiarParaAreaTransferencia(montarLinhaMesResumo());
                if (copiado) {
                    feedbackCopiarLinha('Linha do mês copiada!');
                } else {
                    feedbackCopiarLinha('Não foi possível copiar. Verifique as permissões do navegador.', 'erro');
                }
            } catch (erro) {
                console.error('Erro ao copiar linha do resumo:', erro);
                feedbackCopiarLinha('Erro ao copiar a linha do mês.', 'erro');
            }
        }

        // --- Consolidado: CSV (evolução mensal + total do ano) ---
        window.exportarConsolidadoCSV = function() {
            const dados = window.__consolidadoAtual;
            if (!dados) { alert('Carregue o consolidado antes de exportar.'); return; }
            const nomes = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
            const linhas = [];
            linhas.push('Mês;Plantões;Horas;Valor Total;Valor/Hora Médio');
            for (let m = 1; m <= 12; m++) {
                if (!dados.meses[m]) continue;
                const mes = dados.meses[m];
                const media = mes.horas > 0 ? (mes.valor / mes.horas) : 0;
                linhas.push(`${nomes[m]};${mes.plantoes};${csvNumero(mes.horas, 1)};${csvNumero(mes.valor)};${csvNumero(media)}`);
            }
            linhas.push(`TOTAL;${dados.totalPlantoes};${csvNumero(dados.totalHoras, 1)};${csvNumero(dados.totalValor)};${csvNumero(dados.mediaHora)}`);
            const csv = '\uFEFF' + linhas.join('\r\n');
            window.Utils.baixarArquivo(`consolidado_${dados.ano}.csv`, csv, 'text/csv;charset=utf-8');
        };

        // --- Consolidado: PDF via window.print ---
        window.exportarConsolidadoPDF = function() {
            const dados = window.__consolidadoAtual;
            imprimirSecao('consolidado', 'Consolidado Anual', dados ? String(dados.ano) : '');
        };

        // Expose functions to window for onclick handlers in HTML
        window.mostrarSecao = mostrarSecao;
        window.mostrarNfseAba = mostrarNfseAba;
        window.filtrarResumo = filtrarResumo;
        window.navegarResumo = navegarResumo;
        window.setResumoDefaults = setResumoDefaults;
        window.copiarLinhaResumo = copiarLinhaResumo;
        window.fecharPopup = fecharPopup;
        window.editarPlantao = editarPlantao;
        window.excluirPlantao = excluirPlantao;
        window.excluirOcorrenciaIndividual = excluirOcorrenciaIndividual;
        window.excluirOcorrenciaEFuturas = excluirOcorrenciaEFuturas;
        window.abrirPopupResumo = abrirPopupResumo;
        window.adicionarPlantaoAoCalendario = adicionarPlantaoAoCalendario;
        window.adicionarSerieAoCalendario = adicionarSerieAoCalendario;
        window.carregarConsolidado = carregarConsolidado;
        window.cadastrarPlantaoComData = cadastrarPlantaoComData;
        // atualizarCalendario já está em window (definida na linha 251)
    })();