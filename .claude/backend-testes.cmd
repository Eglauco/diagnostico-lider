@echo off
rem O back-end local para os testes no navegador: igual ao "backend", mas sem os e-mails dos pedidos da
rem Store (LOJA_EMAILS=false). O sino continua; o resto dos e-mails segue o backend/.env.
set "LOJA_EMAILS=false"
call "%~dp0backend.cmd"
