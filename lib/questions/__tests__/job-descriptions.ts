/** Sample postings across technical fields, written for the tests. */
export const SAMPLE_JDS = {
  react: `Frontend Developer
We need a developer to build our dashboard in React and Redux. You will write JavaScript and TypeScript,
style with CSS and HTML, and care about web performance. Unit tests with Jest are expected.`,
  linux: `Linux System Administrator
Maintain our RHEL and Ubuntu servers. Write Bash shell scripts, manage DNS and TCP/IP networking,
and support MySQL databases. DevOps experience with CI/CD is a plus.`,
  java: `Senior Backend Engineer
Design microservices in Java with Spring Boot. Work with Kafka, PostgreSQL and Kubernetes on AWS.
Strong data structures and algorithms and system design skills.`,
  data: `Data Engineer
Build data pipelines with Apache Spark and Airflow into Snowflake. Python and SQL every day.`,
  ml: `Machine Learning Engineer
Train and deploy deep learning models with PyTorch. Experience with NLP, LLMs and MLOps. Python required.`,
  security: `Security Analyst
Run penetration testing against web applications using Burp Suite, follow OWASP, monitor the SIEM
and lead incident response.`,
  qa: `QA Automation Engineer
Write test automation with Selenium and Java, maintain test cases and run load tests with JMeter.`,
  embedded: `Embedded Firmware Engineer
Write embedded C for STM32 microcontrollers, work with RTOS, UART, SPI and I2C, and debug with an oscilloscope.`,
  electronics: `Hardware Design Engineer
Analog and digital circuit design, PCB layout in Altium, schematics, FPGA work in Verilog and power electronics.`,
  mechanical: `Mechanical Design Engineer
Design pressure vessels and shell and tube heat exchangers in SolidWorks. Run FEA in ANSYS, apply GD&T,
check angular velocity limits of rotating parts, weld to AWS D1.1, and react quickly to site issues.
HVAC system design and unit testing of prototypes. Attend networking events.`,
  civil: `Site Engineer (Civil)
Structural analysis in STAAD Pro and ETABS, reinforced concrete drawings in AutoCAD, quantity surveying
and supervision of civil works.`,
  devops: `DevOps Engineer
Run services on AWS with Docker and Kubernetes, write Terraform, and own our CI/CD pipelines.`,
  cloud: `Cloud Engineer
Manage Azure and Google Cloud subscriptions, identity, networking and cost.`,
  android: `Android Developer
Build our app in Kotlin with Jetpack Compose for Android.`,
  ios: `iOS Developer
Write Swift and SwiftUI for our iPhone app.`,
  flutter: `Flutter Developer
Ship Flutter and Dart apps to both stores.`,
  electrical: `Electrical Engineer
Design power systems and switchgear, size distribution transformers, and program PLCs with SCADA.`,
  analyst: `Data Analyst
Build Power BI dashboards and write SQL queries for the sales team.`,
  dba: `Database Administrator
Tune PostgreSQL and SQL Server, and look after MongoDB and Redis.`,
  dotnet: `.NET Developer
Build APIs in C# and ASP.NET Core with SQL Server.`,
  python: `Python Developer
Build REST APIs with Django and PostgreSQL.`,
  cpp: `C++ Developer
Write low latency C++ services on Linux.`,
  go: `Backend Engineer (Golang)
Write services in Golang with GraphQL.`,
  rust: `Rust Developer
Build storage engines in Rust.`,
  ruby: `Ruby on Rails Developer
Maintain our Ruby on Rails product.`,
  php: `PHP Developer
Build features in PHP and Laravel with MySQL.`,
  angular: `Angular Developer
Angular 17, TypeScript, RxJS, HTML and SCSS.`,
  vue: `Vue.js Developer
Build interfaces with Vue and JavaScript.`,
} as const;

/** A technical job the bank knows nothing about. */
export const UNCOVERED_JD = `Chemical Process Engineer
Run distillation columns and reactors, do mass balances and HAZOP reviews.`;
