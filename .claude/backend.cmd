@echo off
rem Sobe o back-end local (porta 8080) pelo preview do Claude Code (.claude/launch.json, "backend").
rem Usa o JDK 27 portatil quando ele existe (o do sistema e o 21; ver CLAUDE.md) e um tmp de caminho
rem curto para o socket do JDK: sem ele, o Tomcat pode falhar com "Unable to establish loopback
rem connection". O backend/.env (Resend desviado, S3, admin) e lido da pasta backend.
setlocal
if exist "%USERPROFILE%\.jdks\jdk-27.0.1.0.2+1\bin\java.exe" set "JAVA_HOME=%USERPROFILE%\.jdks\jdk-27.0.1.0.2+1"
if not exist "%USERPROFILE%\.jdks\tmp" mkdir "%USERPROFILE%\.jdks\tmp"
for %%I in ("%USERPROFILE%\.jdks\tmp") do set "TMP_CURTO=%%~sI"
cd /d "%~dp0..\backend" || exit /b 1
call .\mvnw.cmd spring-boot:run "-Dspring-boot.run.jvmArguments=-Djdk.net.unixdomain.tmpdir=%TMP_CURTO%"
