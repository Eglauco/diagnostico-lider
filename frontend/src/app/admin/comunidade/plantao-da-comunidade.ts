import { Component, computed, DOCUMENT, inject, signal } from '@angular/core';

import { problemaEmail } from '../../compartilhado/email';
import { falhaDe, falhaDoCampo } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { PainelDaComunidade } from './painel-da-comunidade';

type Campo = 'titular' | 'substituta';

/**
 * O plantão das denúncias graves (GET/PUT /api/admin/comunidade/plantao): os e-mails de quem recebe o aviso na hora
 * quando alguém denuncia o que envolve criança ou adolescente, conteúdo íntimo, risco de vida, crime contra a mulher ou crime
 * e conteúdo ilegal, no mural, nas aulas ou nas mensagens. O e-mail leva só o motivo, a comunidade e o link do painel, nunca o
 * texto. A substituta é opcional; os dois são e-mails de usuários do painel.
 */
@Component({
  selector: 'app-plantao-da-comunidade',
  imports: [Icone],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './comunidade.css'],
  host: { class: 'block' },
  styles: `
    .campo + .erro-campo,
    .campo + .ajuda {
      margin-top: 6px;
    }
    .rotulo-opcional {
      color: var(--color-abeto-2);
      font-weight: 400;
    }
    .salvar {
      width: 100%;
      margin-top: 16px;
    }
    @media (min-width: 640px) {
      .salvar {
        width: auto;
      }
    }
    .sem-plantao {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-top: 12px;
      padding: 10px 12px;
      border-radius: 14px;
      background: var(--color-plato-suave);
      color: #6b4300;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.35;
    }
  `,
  template: `
    <section class="caixa" aria-labelledby="plantao-titulo">
      <h3 id="plantao-titulo" class="flex items-center gap-2 text-[16px] font-bold">
        <app-icone nome="pessoa" [tamanho]="20" /> Plantão das denúncias graves
      </h3>
      <p class="ajuda mt-1">
        Criança ou adolescente, conteúdo íntimo, risco de vida, crime contra a mulher e conteúdo
        ilegal avisam estes e-mails na hora, no mural, nas aulas e nas mensagens. Vai só o motivo e
        o link do painel, nunca o texto.
      </p>

      @if (carregando()) {
        <p class="ajuda mt-4" role="status">Carregando o plantão…</p>
      } @else if (erroAoLer(); as e) {
        <div class="mt-4" role="alert">
          <p class="erro-campo"><app-icone nome="alerta" [tamanho]="16" /> {{ e }}</p>
          <button type="button" class="botao-pequeno mt-2" (click)="ler()">Tentar de novo</button>
        </div>
      } @else {
        @if (!salvo().titular) {
          <p class="sem-plantao">
            <app-icone nome="alerta" [tamanho]="18" /> Ninguém de plantão: as denúncias graves não
            avisam ninguém por e-mail.
          </p>
        }
        <form class="mt-4" (submit)="salvar($event)" novalidate>
          <label class="campo-rotulo" for="plantao-titular">E-mail de quem está de plantão</label>
          <input
            #campoTitular
            id="plantao-titular"
            class="campo"
            type="email"
            inputmode="email"
            autocomplete="email"
            autocapitalize="off"
            spellcheck="false"
            [value]="titular()"
            [attr.aria-invalid]="!!erros().titular || null"
            [attr.aria-describedby]="erros().titular ? 'plantao-titular-erro' : null"
            (input)="mudar('titular', campoTitular.value)"
          />
          @if (erros().titular; as e) {
            <p id="plantao-titular-erro" class="erro-campo">
              <app-icone nome="alerta" [tamanho]="16" /> {{ e }}
            </p>
          }

          <label class="campo-rotulo mt-4" for="plantao-substituta">
            E-mail da substituta <span class="rotulo-opcional">(opcional)</span>
          </label>
          <input
            #campoSubstituta
            id="plantao-substituta"
            class="campo"
            type="email"
            inputmode="email"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            [value]="substituta()"
            [attr.aria-invalid]="!!erros().substituta || null"
            [attr.aria-describedby]="
              erros().substituta ? 'plantao-substituta-erro plantao-dica' : 'plantao-dica'
            "
            (input)="mudar('substituta', campoSubstituta.value)"
          />
          @if (erros().substituta; as e) {
            <p id="plantao-substituta-erro" class="erro-campo">
              <app-icone nome="alerta" [tamanho]="16" /> {{ e }}
            </p>
          }
          <p id="plantao-dica" class="ajuda mt-1.5">
            Cobre quando a titular não pode. Use e-mails de quem entra no painel.
          </p>

          @if (falha(); as f) {
            <p class="erro-campo mt-3" role="alert">
              <app-icone nome="alerta" [tamanho]="16" /> {{ f }}
            </p>
          }
          <button type="submit" class="botao-primario salvar" [attr.aria-busy]="salvando() || null">
            {{ salvando() ? 'Salvando…' : 'Salvar o plantão' }}
          </button>
          <p class="ajuda mt-2" role="status">{{ confirmacao() }}</p>
        </form>
      }
    </section>
  `,
})
export class PlantaoDaComunidade {
  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);

  protected readonly carregando = signal(true);
  protected readonly erroAoLer = signal<string | null>(null);
  /** O que está salvo no servidor. */
  protected readonly salvo = signal<{ titular: string; substituta: string }>({
    titular: '',
    substituta: '',
  });
  protected readonly titular = signal('');
  protected readonly substituta = signal('');
  /** Os erros de cada campo (só depois de tentar salvar, ou os que o servidor mandou). */
  protected readonly erros = signal<Partial<Record<Campo, string>>>({});
  protected readonly falha = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly confirmacao = signal('');
  private readonly tentou = signal(false);

  private readonly problemas = computed<Partial<Record<Campo, string>>>(() => {
    const titular = this.titular().trim();
    const substituta = this.substituta().trim();
    const r: Partial<Record<Campo, string>> = {};
    if (!titular) r.titular = 'Escreva o e-mail de quem está de plantão.';
    else {
      const p = problemaEmail(titular);
      if (p) r.titular = p;
    }
    if (substituta) {
      const p = problemaEmail(substituta);
      if (p) r.substituta = p;
      else if (substituta.toLowerCase() === titular.toLowerCase())
        r.substituta = 'A substituta precisa ser outra pessoa.';
    }
    return r;
  });

  constructor() {
    void this.ler();
  }

  protected async ler(): Promise<void> {
    this.carregando.set(true);
    this.erroAoLer.set(null);
    try {
      const p = await this.painel.plantao();
      const salvo = { titular: p.titular ?? '', substituta: p.substituta ?? '' };
      this.salvo.set(salvo);
      this.titular.set(salvo.titular);
      this.substituta.set(salvo.substituta);
    } catch (e) {
      this.erroAoLer.set(
        falhaDe(e, 'Não deu para carregar o plantão. Confira a internet e tente de novo.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  protected mudar(campo: Campo, valor: string): void {
    (campo === 'titular' ? this.titular : this.substituta).set(valor);
    this.confirmacao.set('');
    // Depois de tentar salvar, o erro do campo some assim que ele fica certo.
    if (this.tentou()) this.erros.set(this.problemas());
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) return;
    this.tentou.set(true);
    this.falha.set(null);
    this.confirmacao.set('');
    const problemas = this.problemas();
    this.erros.set(problemas);
    if (problemas.titular || problemas.substituta) {
      this.documento
        .getElementById(problemas.titular ? 'plantao-titular' : 'plantao-substituta')
        ?.focus();
      return;
    }
    this.salvando.set(true);
    try {
      const p = await this.painel.salvarPlantao({
        titular: this.titular().trim(),
        substituta: this.substituta().trim() || null,
      });
      const salvo = { titular: p.titular ?? '', substituta: p.substituta ?? '' };
      this.salvo.set(salvo);
      this.titular.set(salvo.titular);
      this.substituta.set(salvo.substituta);
      this.tentou.set(false);
      this.confirmacao.set('Plantão salvo.');
    } catch (e) {
      const titular = falhaDoCampo(e, 'titular');
      const substituta = falhaDoCampo(e, 'substituta');
      if (titular || substituta) {
        const doServidor: Partial<Record<Campo, string>> = {};
        if (titular) doServidor.titular = titular;
        if (substituta) doServidor.substituta = substituta;
        this.erros.set(doServidor);
      } else {
        this.falha.set(falhaDe(e, 'Não deu para salvar o plantão. Tente de novo.'));
      }
    } finally {
      this.salvando.set(false);
    }
  }
}
