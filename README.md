# Production Efficiency Management

[Português (Brasil)](README.pt-BR.md) · [Automated checks](https://github.com/pedrodenadai29/production-efficiency-management/actions) · [Visual portfolio](https://github.com/pedrodenadai29/pedrodenadai29/blob/main/docs/portfolio-previews.md)

## Overview

Industrial management platform for production efficiency, capacity, workforce allocation and operational decision support. Public reference baseline: E102; local simulation uses synthetic data.

## Features

- Management and operational views for targets, output, efficiency, capacity and staffing by plant, sector, product and period.
- Industrial master data, production and routing-time imports in UTF-8 CSV/XLSX.
- Workforce transfer requests, offers, acceptance/release and history with role restrictions.
- Excel/PDF reporting, local knowledge assistant and management, process engineering and plant/sector access profiles.

## Visual demonstration

![Production efficiency — local demonstration](https://raw.githubusercontent.com/pedrodenadai29/pedrodenadai29/f6f7206f326c75eed7453d5fefc416accbfad204/docs/previews/eficiencia.jpg)

Reviewed local access interface; no operational records or credentials are displayed.

## Technology stack

HTML, CSS, modular JavaScript, Python 3.10+, HTTP server, SQLite, CSV/XLSX. Separate local simulation and shared persistence.

## Installation and usage

For local simulation, open `index.html` in Chrome or Edge. For the shared local Windows server, set `EFICIENCIA_GERENCIAL_SENHA` and `EFICIENCIA_PROCESSOS_SENHA` and run `INICIAR_EFICIENCIA.bat`, or:

```bash
python servidor.py --host 127.0.0.1 --port 8003
```

Default address: `http://127.0.0.1:8003`. The shared database is created at `dados/eficiencia.sqlite3`; simulation data are not copied. Optional local simulation protection uses `config.js` based on `config.example.js`.

## Data, security and limitations

The shared mode uses HttpOnly session cookies and server-side authorization; local simulation protection is not equivalent. The TEEP/HCM integration is mocked in this baseline. Daily production import can replace the synchronized dataset; consult the import documentation first. Keep operational data, configuration, backups and logs outside Git. Do not expose the development server without security review.

## Project documentation

[Project context](PROJECT_CONTEXT.md) · [Changelog](CHANGELOG.md) · [Import guide](docs/IMPORTACOES.md) · [Security](SECURITY.md)

The original Portuguese documentation is preserved in [README.pt-BR.md](README.pt-BR.md), including additional configuration details and limitations.
