import { inject, Pipe, PipeTransform, Service } from '@angular/core';
import { Router, UrlTree } from '@angular/router';

import { rotaDoMentor } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import type { Membro } from './dados-da-comunidade';

/** A parte da página do mentor onde chega quem vem da comunidade. */
const PARTE_DA_COMUNIDADE = 'comunidade';

/**
 * Onde o nome e a foto de alguém da comunidade levam: ao perfil do líder ou, de quem é mentor, à página dele, já na
 * parte da comunidade (o mentor tem uma página só). O mentor sem conteúdo à mostra não tem página: fica com o perfil.
 */
@Service()
export class CaminhoDoPerfil {
  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoDoPortal);

  para(m: Pick<Membro, 'codigo' | 'mentor'>): UrlTree {
    return (
      this.doMentor(m) ?? this.router.createUrlTree(['/portal-lider/comunidade/lider', m.codigo])
    );
  }

  /** A página do mentor, na parte da comunidade (nula para quem não é mentor ou não tem página). */
  doMentor(m: Pick<Membro, 'mentor'>): UrlTree | null {
    const mentor = m.mentor ? this.catalogo.mentorPorId(m.mentor) : null;
    return mentor
      ? this.router.createUrlTree(rotaDoMentor(mentor), { fragment: PARTE_DA_COMUNIDADE })
      : null;
  }
}

/** Uso: [routerLink]="membro | paraOPerfil". */
@Pipe({ name: 'paraOPerfil' })
export class ParaOPerfil implements PipeTransform {
  private readonly caminho = inject(CaminhoDoPerfil);

  transform(m: Pick<Membro, 'codigo' | 'mentor'>): UrlTree {
    return this.caminho.para(m);
  }
}
