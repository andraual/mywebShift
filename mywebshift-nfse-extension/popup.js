// MyShift NFS-e - Popup JavaScript
// Lógica da popup do navegador - comunicacao com content script e background

document.addEventListener('DOMContentLoaded', function () {
  // Event listener para o botão Preencher DPS
  const btnPreencher = document.getElementById('btn-preencher-dps');

  if (btnPreencher) {
    btnPreencher.addEventListener('click', function () {
      // Identificar a aba ativa e enviar mensagem ao content script dessa aba
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        if (chrome.runtime.lastError || !tabs || tabs.length === 0) {
          console.error('Erro ao consultar abas ativas:', chrome.runtime.lastError);
          alert('Erro ao identificar a aba ativa. Por favor, recarregue a extensão.');
          return;
        }

        const tab = tabs[0];
        const url = tab.url || '';

        // Verificar se a aba é compatível (domínios do Emissor Nacional)
        const domniosEmissor = ['nfse.gov.br', 'sefin.nfse.gov.br'];
        const ehDominioEmissor = domniosEmissor.some((dominio) =>
          url.includes(dominio)
        );

        if (!ehDominioEmissor) {
          alert(
            'O preenchimento automático só está disponível na página do Emissor Nacional.\n\n' +
              'Por favor, abra uma aba do Emissor Nacional (nfse.gov.br ou sefin.nfse.gov.br) e tente novamente.'
          );
          return;
        }

        // Enviar mensagem diretamente ao content script da aba ativa.
        // A configuração fiscal é obtida pelo content script via ponte segura (MyShift -> extensão).
        chrome.tabs.sendMessage(tab.id, {
          from: 'popup',
          type: 'preencher-nfse',
          dados: {}
        }, function (response) {
          if (chrome.runtime.lastError) {
            // Content script não encontrado ou erro de conexão
            if (
              chrome.runtime.lastError.message &&
              chrome.runtime.lastError.message.includes(
                'Could not establish connection'
              )
            ) {
              alert(
                'O content script não foi carregado nesta aba. Por favor, certifique-se de que a página foi carregada completamente e tente novamente.'
              );
            } else {
              alert(
                'Erro ao comunicar com o content script: ' + chrome.runtime.lastError.message
              );
            }
          } else if (response) {
            // Aqui recebemos a resposta FINAL estruturada do content script
            // Tipos possíveis: 'concluido', 'interrompido', 'erro'

            if (response.status === 'concluido') {
              // Preenchimento concluído com sucesso
              const camposPreenchidos = response.preenchidos || [];
              alert(
                'Preenchimento automático concluído com sucesso!\n\n' +
                  'Campos preenchidos: ' +
                  camposPreenchidos.length +
                  '\n' +
                  'Nomes dos campos: ' +
                  camposPreenchidos.join(', ') +
                  '\n\n' +
                  'Campos não encontrados: ' +
                  (response.naoEncontrados || []).join(', ')
              );
            } else if (response.status === 'interrompido') {
              // Preenchimento concluído com avisos
              const camposPreenchidos = response.preenchidos || [];
              alert(
                'Preenchimento concluído com avisos!\n\n' +
                  'Campos preenchidos: ' +
                  camposPreenchidos.length +
                  '\n' +
                  'Nomes dos campos: ' +
                  camposPreenchidos.join(', ') +
                  '\n\n' +
                  'Campos não encontrados: ' +
                  (response.naoEncontrados || []).join(', ')
              );
            } else if (response.status === 'erro') {
              // Ocorreu um erro durante o preenchimento
              alert(
                'Erro durante o preenchimento automático:\n\n' + response.mensagem
              );
            }
          } else {
            // Nenhuma resposta recebida
            alert(
              'Não foi possível comunicar com o content script. Verifique se a página do Emissor Nacional está aberta.'
            );
          }
        });
      });
    });
  }
});