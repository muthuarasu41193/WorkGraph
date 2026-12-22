/**
 * Which technical skills a job description names. Pure.
 *
 * Precision matters more than recall here: a mechanical engineer's "angular velocity",
 * "shell and tube" or "AWS D1.1" welding code must not bring up web or cloud questions.
 * A skill the list misses is still read by the AI that writes predicted questions.
 */

export type JdSkill = {
  /** Lower-case key. Bank questions are tagged with these. */
  key: string;
  name: string;
  mentions: number;
  /** Position of the first mention. */
  at: number;
};

type Rule = { key: string; name: string; patterns: RegExp[] };

/** Bounded on both sides by something that is not a letter or digit. */
const word = (source: string) => new RegExp(`(?<![A-Za-z0-9])(?:${source})(?![A-Za-z0-9])`, "gi");
const exact = (source: string) => new RegExp(`(?<![A-Za-z0-9])(?:${source})(?![A-Za-z0-9])`, "g");
const rule = (key: string, name: string, ...patterns: RegExp[]): Rule => ({ key, name, patterns });

/** Every skill here has questions in the bundled bank. */
const RULES: Rule[] = [
  rule("javascript", "JavaScript", word("javascript|ecmascript|es6|node\\.?js"), exact("JS|Node(?=\\s*[,/)])")),
  rule("typescript", "TypeScript", word("typescript")),
  rule(
    "react",
    "React",
    // "React" the library, not "react to incidents".
    exact("React(?:\\.?[Jj][Ss])?(?!\\s+(?:to|quickly|fast|well|calmly|appropriately|effectively|promptly)\\b)"),
    word("react\\.js|reactjs|react[\\s-]native"),
    // In a list such as "html, react, css". The literal comes first so a long run of spaces stays cheap.
    /react(?<=[,/|(][ \t]{0,3}react)(?=[ \t]{0,3}(?:[,/|)]|$))/gim,
  ),
  rule("redux", "Redux", word("redux")),
  rule("react native", "React Native", word("react[\\s-]native")),
  rule("vue", "Vue", word("vue(?:\\.?js)?|nuxt(?:\\.?js)?")),
  rule(
    "angular",
    "Angular",
    exact("Angular(?:JS)?(?!\\s+(?:velocity|momentum|contact|displacement|acceleration|measurements?|position|bearings?|resolution|speed|frequency|deflection)\\b)"),
    word("angular\\.?js"),
  ),
  rule("html", "HTML", word("html5?")),
  rule("css", "CSS", word("css3?|sass|scss|tailwind(?:\\s?css)?")),
  rule("http", "HTTP", /(?<![A-Za-z0-9])https?(?![A-Za-z0-9:])/gi, word("rest(?:ful)? apis?|websockets?")),
  rule(
    "networking",
    "Networking",
    word("tcp(?:/ip)?|udp|dns|dhcp|subnet(?:s|ting)?|ccna|ccnp|routing and switching|computer networks?|network(?:ing)? (?:protocols?|engineer(?:ing)?|administrat(?:ion|or)|fundamentals|security)"),
  ),
  rule("linux", "Linux", word("linux|unix|ubuntu|centos|rhel|red ?hat")),
  rule("shell scripting", "Shell scripting", word("bash|shell[\\s-](?:script(?:s|ing)?|programming)")),
  rule("sql", "SQL", word("sql|t-sql|pl/sql|postgres(?:ql)?|mysql|mariadb")),
  rule("mysql", "MySQL", word("mysql|mariadb")),
  rule("devops", "DevOps", word("devops|sre|site reliability|ci\\s?/\\s?cd")),
  rule("system design", "System design", word("system design|systems design|distributed systems?|microservices?|high[\\s-]level design|software architecture|scalable (?:systems?|services?|backend)")),
  rule("data structures", "Data structures", word("data structures?|dsa")),
  rule("algorithms", "Algorithms", word("data structures (?:and|&) algorithms|algorithms (?:and|&) data structures|dsa|competitive programming|coding interviews?")),
  rule("web performance", "Web performance", word("web performance|core web vitals|front[\\s-]?end performance|page speed")),
  rule("testing", "Testing", word("unit[\\s-]test(?:s|ing)?|test automation|automated test(?:s|ing)?|integration test(?:s|ing)?|jest")),
  rule("java", "Java", word("java(?![\\s-]?script)|j2ee")),
  rule("spring", "Spring", word("spring[\\s-]?boot|spring (?:framework|mvc|cloud)|hibernate")),
  rule("python", "Python", word("python")),
  // Capital "Flask" only: a lab has volumetric flasks.
  rule("django", "Django", word("django|fastapi"), exact("(?<![Vv]olumetric |[Cc]onical )Flask")),
  rule("kotlin", "Kotlin", word("kotlin")),
  // "Swift resolution of tickets" is not the language.
  rule(
    "swift",
    "Swift",
    exact("SwiftUI"),
    exact("Swift(?=\\s*(?:[,/|)&.;]|$|developer|engineer|programming|and (?:Objective|Kotlin|iOS|UIKit)))"),
    word("objective-c|ios (?:developer|development|engineer)"),
  ),
  rule("android", "Android", word("android")),
  // Lower-case "flutter" is also wing vibration and audio distortion.
  rule("flutter", "Flutter", exact("Flutter"), word("dart|flutter (?:developer|sdk|apps?)")),
  rule("csharp", "C# / .NET", /(?<![A-Za-z0-9])(?:c#|\.net|asp\.net)(?![A-Za-z0-9])/gi),
  rule("cpp", "C++", /(?<![A-Za-z0-9])c\+\+/gi),
  rule("c", "C", word("embedded c|c programming"), /(?<![A-Za-z0-9])C(?=\s*(?:\/\s*C\+\+|,\s*C\+\+| and C\+\+))/g),
  rule("go", "Go", word("golang|go lang")),
  rule("rust", "Rust", exact("Rust(?!\\s+(?:prevention|protection|removal|proof|resistan\\w*))")),
  // Lower-case "rails" are guard rails.
  rule("ruby", "Ruby", word("ruby"), exact("Rails(?=\\s*(?:[,/)]|developer|engineer|API|app))")),
  rule("php", "PHP", word("php|laravel")),
  rule("graphql", "GraphQL", word("graphql")),
  rule("postgresql", "PostgreSQL", word("postgres(?:ql)?|pl/pgsql")),
  rule("oracle", "Oracle and SQL Server", word("oracle (?:db|database|dba|pl/sql)|sql server|t-sql|mssql")),
  rule("nosql", "NoSQL", word("nosql|mongodb|mongo ?db|cassandra|dynamodb")),
  rule("redis", "Redis", word("redis")),
  rule("kafka", "Kafka", word("kafka|rabbitmq")),
  rule("spark", "Spark", word("apache spark|pyspark|spark (?:sql|streaming|jobs?)|hadoop|databricks"), exact("Spark(?=\\s*[,/)])")),
  // Lower-case "airflow" is what an HVAC or cooling job moves.
  rule(
    "airflow",
    "Data engineering",
    word("apache airflow|airflow dags?|dbt|etl|data engineer(?:ing)?|data pipelines?|data warehous(?:e|ing)|snowflake|bigquery|redshift"),
    exact("Airflow(?!\\s+(?:analysis|rate|through|control|management|measurement|simulation|design|and (?:duct|cooling|temperature)))"),
  ),
  // "AWS D1.1" is the American Welding Society.
  rule("aws", "AWS", word("aws(?!\\s*D\\d)|amazon web services|ec2|aws lambda")),
  rule("azure", "Azure", word("azure")),
  rule("gcp", "Google Cloud", word("gcp|google cloud")),
  rule("docker", "Docker", word("docker")),
  rule("kubernetes", "Kubernetes", word("kubernetes|k8s|helm charts?")),
  rule("terraform", "Terraform", word("terraform|ansible|infrastructure as code")),
  rule("machine learning", "Machine learning", word("machine learning|deep learning|data scien(?:ce|tist)|pytorch|tensorflow|scikit[\\s-]learn|nlp|computer vision|llms?|generative ai|mlops")),
  rule("analytics", "Data analysis", word("power ?bi|tableau|data analy(?:sis|tics|st)|pandas")),
  rule("security", "Security", word("penetration test(?:ing|er)?|pentest(?:ing)?|siem|soc analyst|owasp|(?:security|cyber) incident response|incident response (?:plans?|playbooks?)|vulnerability (?:assessment|management)|cyber ?security|information security|application security|burp suite")),
  rule(
    "qa",
    "Software testing",
    word("selenium|appium|cypress|playwright|test ?ng|junit|jmeter|sdet|(?:software|manual|regression|automation|functional|api) test(?:s|ing|er)?|senior qa|qa (?:engineer|analyst|lead|tester|automation)|quality assurance (?:engineer|analyst|tester)|test automation engineer"),
    word("(?:write|writing|execute|executing|design|designing) test (?:cases|plans)"),
  ),
  rule("embedded", "Embedded systems", word("embedded (?:systems?|software|sw|platforms?|c|linux|developer|engineer(?:ing)?|firmware|hardware|programming|devices?)|firmware|freertos|rtos|microcontrollers?|stm32|arm cortex|uart|i2c|spi (?:bus|interface|protocol)|can bus|device drivers?")),
  rule("electronics", "Electronics", word("pcb|analog (?:circuits?|design)|digital (?:circuits?|design)|circuit design|schematics?|vlsi|verilog|systemverilog|vhdl|fpga|rtl design|oscilloscopes?|power electronics|altium|kicad|orcad")),
  // "PLC" alone is often a company suffix, and "transformers" a machine learning model.
  rule(
    "electrical",
    "Electrical",
    word("scada|switchgear|circuit breakers?|ht ?/ ?lt|motors?,? (?:and )?transformers|(?:power|distribution|current|voltage) transformers?|transformer (?:design|testing|maintenance)|power systems?|substations?|relay protection|programmable logic controllers?|ladder (?:logic|diagrams?)|allen[\\s-]bradley|hmi|electrical (?:engineer(?:ing)?|design|wiring|panels?|maintenance|technician)"),
    // Companies are not written in the plural.
    exact("PLCs"),
    exact("PLC(?=\\s+(?:programm\\w*|logic|troubleshoot\\w*|engineer|technician|experience|based|systems?|and SCADA))"),
    exact("(?<=(?:[Ss]iemens|[Pp]rogram|[Pp]rogramming) )PLC"),
  ),
  rule("mechanical", "Mechanical design", word("solidworks|catia|creo|ansys|gd&t|finite element|fea|cfd|hvac|thermodynamics|heat exchangers?|heat transfer|machine design|sheet metal|injection mou?lding|cnc|mechanical (?:engineer(?:ing)?|design)")),
  rule("civil", "Civil and structural", word("staad(?:\\.?pro)?|etabs|revit|reinforced concrete|rcc|structural (?:analysis|design|engineer(?:ing)?)|geotechnical|total station|surveying and levell?ing|road project|(?:quantity|land|topographic(?:al)?) survey(?:ing|or)?|site engineer|civil (?:engineer(?:ing)?|works)")),
  rule("cad", "CAD", word("autocad|cad")),
];

export const SKILL_KEYS: readonly string[] = RULES.map((r) => r.key);

/** Skills the text names, most mentioned first, then by first mention. */
export function detectSkills(text: string): JdSkill[] {
  const found: JdSkill[] = [];
  for (const { key, name, patterns } of RULES) {
    const starts = new Set<number>();
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) starts.add(match.index);
    }
    if (starts.size > 0) found.push({ key, name, mentions: starts.size, at: Math.min(...starts) });
  }
  return found.sort((a, b) => b.mentions - a.mentions || a.at - b.at);
}

const TAGS = /<[^>]{0,500}>/g;
const ENTITIES: Record<string, string> = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&#39;": "'", "&quot;": '"' };

/** Listing descriptions sometimes carry HTML. Plain text only; nothing here is ever rendered as markup. */
export function plainText(value: string): string {
  return value
    .replace(TAGS, " ")
    .replace(/&(?:nbsp|amp|lt|gt|#39|quot);/g, (entity) => ENTITIES[entity] ?? " ")
    // Control and invisible characters.
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
