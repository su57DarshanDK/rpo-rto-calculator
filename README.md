# RPO/RTO Calculator — Cloud Disaster Recovery & Backup Planner

A static, client-side cloud computing planning tool for estimating **Recovery Point Objective (RPO)**, **Recovery Time Objective (RTO)**, **backup frequency**, **backup storage costs**, and **disaster recovery (DR) costs**.

> **Important Disclaimer:** All unit prices in this application are **configurable planning assumptions** for architectural modeling and budgeting. They are **not** live Microsoft Azure prices and should be adjusted to match your organization's actual cloud rate card or Enterprise Agreement.

---

## Features

- **Executive Dashboard:** KPI cards comparing **Required RPO vs. Achievable RPO**, **Required RTO vs. Estimated Recovery Time**, **Recommended Backup Frequency**, and **Total Monthly Resilience Cost**.
- **RPO Calculator:** Models data at risk, transaction exposure, and financial data-loss impact for a target RPO, and evaluates whether your configured backup interval & replication lag meet the target.
- **RTO Calculator:** Breaks down total recovery time into **Detection & Triage**, **Infrastructure Provisioning / Failover**, **Data Restore** (`dataSizeGB / restoreSpeed`), and **Application Validation & Cutover**, comparing the result against your Required RTO.
- **Backup Frequency Planner:** Recommends backup cadence (Full, Incremental, and Transaction Log/Snapshot intervals) based on Required RPO and retention policy.
- **Backup Storage Cost Estimator:** Models full + incremental footprint after compression/deduplication, optional geo-redundancy multiplier, and monthly storage cost.
- **Disaster Recovery Cost Estimator:** Estimates standby DR infrastructure cost (Cold / Pilot Light / Warm / Hot Standby), monthly restore/egress test overhead, and downtime risk exposure.
- **Interactive Charts (Chart.js):**
  - RPO/RTO vs. Monthly Resilience Cost trade-off curve
  - Monthly Cost Breakdown (Storage, DR Standby, Restore/Egress)
  - Backup Storage Growth across the retention window
  - Recovery Time Phase Breakdown vs. Required RTO
- **Transparent Formulas & Assumptions:** Every calculated metric displays its exact formula and the underlying configurable assumptions.
- **Downloadable PDF Report (jsPDF):** One-click client-side PDF export containing scenario inputs, KPI compliance status, cost breakdown, formulas, and embedded chart snapshots.
- **Default Scenario:** Pre-loaded with a **Payroll System** scenario (`Required RPO = 1 hour`), plus additional presets (E-Commerce Platform, Healthcare EHR, Internal Knowledge Base).

---

## Folder Structure

```text
RPO-RTO-Calculator/
├── .github/workflows/azure-static-web-apps.yml   # GitHub Actions CI/CD for Azure SWA
├── assets/favicon.svg                            # Vector app icon
├── css/                                          # Modular responsive stylesheets
│   ├── variables.css
│   ├── base.css
│   ├── layout.css
│   └── components.css
├── js/                                           # Client-side ES modules
│   ├── config.js                                 # Configurable pricing & technical defaults
│   ├── presets.js                                # Workload scenarios (Payroll default)
│   ├── calculators.js                            # Pure calculation & validation engine
│   ├── charts.js                                 # Chart.js visualizations
│   ├── pdfReport.js                              # Client-side jsPDF report generator
│   ├── ui.js                                     # DOM binding & interactive state
│   └── main.js                                   # Application entry point
├── tests/                                        # Automated unit tests & test cases
│   ├── calculators.test.js
│   └── test-cases.md
├── index.html                                    # Single-page application shell
├── staticwebapp.config.json                      # Azure Static Web Apps routing & headers
├── .gitignore
└── README.md
```

---

## Running Locally

Because the application uses native ES modules (`<script type="module">`), serve the folder over a local HTTP server (opening `index.html` directly via `file://` is blocked by browser CORS policies for ES modules).

Using Python:
```bash
python -m http.server 8080
```
Or using Node.js:
```bash
npx serve .
```
Then open `http://localhost:8080` (or the port shown in your terminal).

---

## Running Unit Tests

The pure calculation engine in `js/calculators.js` has zero DOM dependencies and can be tested directly with Node.js (v18+):

```bash
node tests/calculators.test.js
```

See [tests/test-cases.md](tests/test-cases.md) for detailed test specifications.

---

## Deploying to Microsoft Azure Static Web Apps

1. Push this repository to **GitHub**.
2. In the **Azure Portal**, create a new **Static Web App** resource and connect it to your GitHub repository (`main` branch).
   - **Build Presets:** Custom
   - **App location:** `/`
   - **Api location:** *(leave empty)*
   - **Output location:** *(leave empty)*
3. Azure will automatically add `AZURE_STATIC_WEB_APPS_API_TOKEN` to your GitHub repository secrets, or you can copy the deployment token from the Azure Portal into **GitHub → Settings → Secrets and variables → Actions → `AZURE_STATIC_WEB_APPS_API_TOKEN`**.
4. Never commit deployment tokens or secrets to the repository.
