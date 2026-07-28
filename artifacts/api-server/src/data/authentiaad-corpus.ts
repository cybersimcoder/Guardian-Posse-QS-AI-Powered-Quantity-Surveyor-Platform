/**
 * FAM-ADR Authentia Detection Readiness — Labeled Calibration Corpus
 * GP-#1391 CORP-CR — Corpus Integrity Gate
 *
 * 80 samples: 40 AI-generated, 40 human-written.
 * Ground-truth labels used by the calibration runner to measure per-engine
 * F1 / precision / recall and to find optimal decision thresholds.
 *
 * AI samples embed: topic-sentence-first structure, mechanical transitions
 * (Furthermore/Moreover/Additionally), conclusion formulas, vague attributions
 * ("Research suggests", "Studies show"), phantom statistics, and balanced
 * claim→evidence→reasoning cycles.
 *
 * Human samples embed: personal voice, concrete specifics, named sources,
 * irregular paragraph lengths, natural connectors, and tangents.
 */

export interface CorpusSample {
  id: string;
  label: "ai" | "human";
  text: string;
}

export const CORPUS: CorpusSample[] = [
  // ── AI SAMPLES ────────────────────────────────────────────────────────────

  {
    id: "ai-001",
    label: "ai",
    text: "In today's rapidly changing world, artificial intelligence has become a transformative force across numerous industries. Research suggests that organizations embracing AI technologies experience significant competitive advantages. Furthermore, studies show that companies implementing machine learning see productivity increases of up to 40%. Moreover, the integration of AI tools into daily workflows streamlines operations and reduces human error. In conclusion, artificial intelligence represents an essential investment for any forward-thinking organization seeking to remain competitive in the modern marketplace.",
  },
  {
    id: "ai-002",
    label: "ai",
    text: "Climate change represents one of the most pressing challenges facing humanity today. Evidence indicates that global temperatures have risen substantially over the past century due to human activity. Furthermore, scientists agree that continued carbon emissions will accelerate environmental degradation at an unprecedented rate. Additionally, the economic costs of inaction far outweigh the costs of transitioning to renewable energy sources. In conclusion, immediate and coordinated global action is necessary to address the existential threat posed by climate change.",
  },
  {
    id: "ai-003",
    label: "ai",
    text: "Social media platforms have fundamentally transformed the way people communicate and consume information. Studies show that the average person spends over three hours per day on social networking sites, which represents a significant portion of their waking hours. Moreover, research suggests that excessive social media use is correlated with increased rates of anxiety and depression among young people. Furthermore, the spread of misinformation through these platforms poses significant risks to democratic processes. In summary, society must develop more thoughtful approaches to regulating and using social media responsibly.",
  },
  {
    id: "ai-004",
    label: "ai",
    text: "Remote work has emerged as a viable and increasingly preferred employment model in the modern economy. According to experts, productivity among remote workers often exceeds that of their office-based counterparts. Furthermore, companies offering flexible work arrangements report higher employee satisfaction and lower turnover rates. Additionally, the elimination of commutes reduces carbon emissions and improves workers' quality of life. In conclusion, remote work represents a paradigm shift that organizations must embrace to attract and retain top talent.",
  },
  {
    id: "ai-005",
    label: "ai",
    text: "The importance of mental health awareness in educational settings cannot be overstated in contemporary society. Research indicates that one in four students experiences significant psychological distress during their academic careers. Furthermore, schools that implement comprehensive mental health programs see measurable improvements in academic performance and student well-being. Moreover, early intervention strategies have proven highly effective at preventing the escalation of mental health issues into more serious conditions. In summary, investing in student mental health is both a moral imperative and a practical educational strategy.",
  },
  {
    id: "ai-006",
    label: "ai",
    text: "Healthcare innovation driven by data analytics is revolutionizing patient outcomes across medical disciplines. Studies show that predictive algorithms can identify high-risk patients with significantly greater accuracy than traditional diagnostic methods. Furthermore, personalized medicine approaches enabled by genomic data are transforming treatment protocols for complex diseases. Additionally, telemedicine platforms have dramatically expanded access to quality healthcare in underserved communities. In conclusion, the convergence of technology and medicine promises to deliver unprecedented improvements in population health.",
  },
  {
    id: "ai-007",
    label: "ai",
    text: "Financial literacy education plays a crucial role in preparing young people for economic independence. Evidence suggests that individuals who receive formal financial education make more prudent decisions regarding saving, investing, and debt management. Furthermore, research shows that financially literate populations demonstrate greater economic resilience during periods of market volatility. Moreover, schools that incorporate personal finance curricula into their programs produce graduates better equipped to navigate the complexities of modern economic life. In summary, expanding access to financial literacy education should be a priority for policymakers and educators alike.",
  },
  {
    id: "ai-008",
    label: "ai",
    text: "Sustainable agriculture practices offer a compelling solution to the twin challenges of food security and environmental conservation. Experts agree that regenerative farming techniques can restore soil health while maintaining productivity levels comparable to conventional methods. Furthermore, studies indicate that organic farming reduces pesticide runoff and improves biodiversity in agricultural landscapes. Additionally, local food systems shorten supply chains and reduce the carbon footprint associated with food production and distribution. In conclusion, transitioning to sustainable agricultural models is essential for feeding a growing global population without compromising ecological integrity.",
  },
  {
    id: "ai-009",
    label: "ai",
    text: "The proliferation of cybersecurity threats poses an unprecedented challenge to organizations across all sectors of the economy. Research indicates that the average cost of a data breach has increased dramatically over the past decade. Furthermore, sophisticated nation-state actors have demonstrated the capacity to penetrate even well-defended network infrastructures. Moreover, the shift to cloud computing has expanded the attack surface available to malicious actors while simultaneously creating new defensive opportunities. In summary, organizations must adopt comprehensive, layered cybersecurity strategies to protect their critical assets and maintain stakeholder trust.",
  },
  {
    id: "ai-010",
    label: "ai",
    text: "Urban planning philosophies that prioritize walkability and public transit are gaining significant traction among municipal governments. Studies show that cities designed around pedestrian movement report lower rates of obesity and cardiovascular disease among their residents. Furthermore, investment in robust public transportation infrastructure reduces traffic congestion and improves air quality. Additionally, mixed-use zoning creates vibrant communities where residents can meet their daily needs without relying on personal vehicles. In conclusion, human-centered urban design represents the optimal path toward creating sustainable, healthy, and economically dynamic cities.",
  },
  {
    id: "ai-011",
    label: "ai",
    text: "In the modern era, renewable energy technologies have achieved price parity with fossil fuels in many markets around the world. Evidence indicates that solar and wind installations now represent the most cost-effective new electricity generation capacity in most regions. Furthermore, advances in battery storage technology are rapidly resolving the intermittency challenges that previously limited renewable deployment. Moreover, the renewable energy sector has emerged as a significant driver of job creation and economic development in communities transitioning away from fossil fuels. In summary, the energy transition presents both an environmental necessity and an economic opportunity of historic proportions.",
  },
  {
    id: "ai-012",
    label: "ai",
    text: "Digital literacy has become an essential competency for full participation in contemporary economic and civic life. According to experts, individuals lacking basic digital skills face significant disadvantages in employment markets increasingly dominated by technology-driven roles. Furthermore, access to digital tools and connectivity remains deeply unequal across geographic and socioeconomic lines. Additionally, programs that bridge the digital divide have demonstrated measurable improvements in educational attainment and economic mobility among underserved populations. In conclusion, ensuring universal digital literacy must be treated as a fundamental component of modern educational policy.",
  },
  {
    id: "ai-013",
    label: "ai",
    text: "The intersection of ethics and technology presents increasingly complex challenges for researchers, policymakers, and the general public. Studies show that algorithmic bias can perpetuate and amplify existing social inequalities when AI systems are trained on historically skewed datasets. Furthermore, the opacity of many machine learning models makes it difficult to audit their decisions for fairness and accountability. Moreover, existing regulatory frameworks have proven inadequate to address the novel ethical challenges posed by rapidly advancing artificial intelligence. In summary, developing robust ethical guidelines for AI development and deployment must be treated as an urgent policy priority.",
  },
  {
    id: "ai-014",
    label: "ai",
    text: "Voter participation rates represent a critical indicator of democratic health in any society. Research suggests that barriers to voting, including registration requirements and limited polling locations, disproportionately affect marginalized communities. Furthermore, evidence shows that automatic voter registration significantly increases participation among eligible citizens who would otherwise remain unregistered. Additionally, expanding early voting and mail-in ballot options has been demonstrated to improve turnout without increasing the incidence of electoral fraud. In conclusion, removing structural barriers to voting is essential for ensuring that democratic institutions genuinely represent the will of the people.",
  },
  {
    id: "ai-015",
    label: "ai",
    text: "The opioid epidemic continues to devastate communities across the country, demanding urgent and comprehensive responses from public health officials. Studies indicate that overprescription of narcotic painkillers by medical professionals created the initial conditions for widespread addiction. Furthermore, the transition from prescription opioids to illicit fentanyl has dramatically increased overdose mortality in recent years. Moreover, evidence-based treatment approaches combining medication-assisted therapy with psychosocial support have demonstrated significant success in reducing addiction and improving patient outcomes. In summary, addressing the opioid crisis requires a coordinated strategy encompassing prevention, treatment, and harm reduction initiatives.",
  },
  {
    id: "ai-016",
    label: "ai",
    text: "In recent years, the gig economy has reshaped traditional employment relationships in profound and often problematic ways. Research suggests that gig workers experience greater income volatility and reduced access to employer-sponsored benefits compared to their traditionally employed counterparts. Furthermore, the classification of platform workers as independent contractors rather than employees limits their access to labor protections and collective bargaining rights. Additionally, algorithmic management systems used by gig platforms have been found to create exploitative working conditions that erode worker autonomy. In conclusion, policymakers must update labor regulations to ensure that gig workers receive adequate protections and economic security.",
  },
  {
    id: "ai-017",
    label: "ai",
    text: "Bilingual education programs offer numerous cognitive and academic advantages to students who participate in them. Evidence indicates that children who develop proficiency in two or more languages demonstrate superior executive function and problem-solving abilities. Furthermore, studies show that bilingual students consistently outperform monolingual peers on standardized assessments of verbal and spatial reasoning. Moreover, the economic benefits of multilingualism are substantial, as bilingual professionals command higher salaries across a wide range of industries. In summary, expanding access to quality bilingual education represents a wise investment in both individual student potential and national economic competitiveness.",
  },
  {
    id: "ai-018",
    label: "ai",
    text: "The role of public libraries in contemporary society extends far beyond their traditional function as repositories of books and periodicals. According to experts, libraries serve as essential community anchors providing free access to information, technology, and educational programming for all residents. Furthermore, research shows that libraries in underserved communities play a particularly critical role in bridging information and digital access gaps. Additionally, library programs targeting early childhood literacy have demonstrated significant positive effects on school readiness and long-term academic achievement. In conclusion, robust funding for public library systems should be viewed as a fundamental investment in community well-being and educational equity.",
  },
  {
    id: "ai-019",
    label: "ai",
    text: "Supply chain resilience has emerged as a critical strategic priority for businesses operating in an era of increasing global disruption. Studies show that companies with highly concentrated supply chains experienced disproportionate losses during recent global disruptions. Furthermore, diversification of suppliers across multiple geographic regions reduces vulnerability to localized shocks while maintaining operational efficiency. Moreover, investment in supply chain visibility technologies enables companies to identify and mitigate risks before they escalate into costly disruptions. In summary, building resilient supply chains requires a strategic commitment to diversification, transparency, and proactive risk management.",
  },
  {
    id: "ai-020",
    label: "ai",
    text: "The growing prevalence of screen time among children raises important questions about cognitive development and social learning. Research indicates that excessive exposure to digital devices during early childhood may impede the development of language acquisition and social-emotional skills. Furthermore, the displacement of unstructured play by screen-based activities reduces opportunities for creative problem-solving and physical development. Additionally, parents and educators must develop evidence-based strategies for managing children's digital media consumption in ways that support rather than hinder development. In conclusion, a balanced approach to technology use that preserves time for human interaction and imaginative play is essential for healthy child development.",
  },
  {
    id: "ai-021",
    label: "ai",
    text: "Inclusive design principles offer compelling benefits not only for individuals with disabilities but for all users of products and services. Studies suggest that features developed to improve accessibility consistently demonstrate broader usability improvements across the general population. Furthermore, organizations that embed accessibility into their design processes from the outset incur significantly lower remediation costs than those that retrofit accessibility later. Moreover, research confirms that diverse design teams produce more innovative and inclusive solutions than homogeneous groups. In summary, treating accessibility as a fundamental design requirement rather than an afterthought benefits users, organizations, and society as a whole.",
  },
  {
    id: "ai-022",
    label: "ai",
    text: "Prison reform has become an increasingly urgent policy priority as evidence mounts regarding the limited effectiveness of incarceration as a deterrent to crime. Research indicates that recidivism rates remain unacceptably high among individuals released from correctional facilities that prioritize punishment over rehabilitation. Furthermore, investments in education, vocational training, and mental health treatment within correctional institutions have demonstrated significant reductions in reoffending. Additionally, the economic costs of mass incarceration represent a substantial burden on public budgets that could be better directed toward crime prevention and social services. In conclusion, a rehabilitative approach to criminal justice produces better outcomes for offenders, victims, and society.",
  },
  {
    id: "ai-023",
    label: "ai",
    text: "In today's knowledge economy, continuous learning and professional development have become indispensable for career longevity and advancement. Evidence suggests that workers who invest in upskilling are significantly more likely to retain employment during periods of technological disruption. Furthermore, employers that provide robust training and development opportunities experience lower turnover and higher productivity among their workforces. Moreover, the emergence of online learning platforms has dramatically reduced the cost and logistical barriers associated with professional education. In summary, cultivating a culture of lifelong learning is essential both for individual career resilience and organizational adaptability in a rapidly evolving economic landscape.",
  },
  {
    id: "ai-024",
    label: "ai",
    text: "Nutrition education in schools provides essential foundational knowledge that influences students' health behaviors throughout their lives. Studies show that children who receive structured nutrition education demonstrate healthier dietary choices both at school and at home. Furthermore, improved nutritional intake is associated with enhanced cognitive function and academic performance in school-aged children. Additionally, early establishment of healthy eating habits has been linked to reduced rates of obesity and chronic disease in adulthood. In conclusion, integrating comprehensive nutrition education into K-12 curricula represents a cost-effective strategy for improving population health outcomes across generations.",
  },
  {
    id: "ai-025",
    label: "ai",
    text: "The rapid expansion of electric vehicle infrastructure is a critical precondition for achieving meaningful reductions in transportation sector emissions. Research indicates that range anxiety remains the primary barrier to electric vehicle adoption among otherwise interested consumers. Furthermore, strategic investment in public charging networks along major travel corridors would substantially alleviate this concern and accelerate adoption. Moreover, time-of-use electricity pricing can incentivize EV owners to charge during off-peak hours, reducing strain on the grid and lowering their energy costs. In summary, coordinated public and private investment in charging infrastructure is essential to realizing the full emissions reduction potential of electric vehicle technology.",
  },
  {
    id: "ai-026",
    label: "ai",
    text: "Workplace diversity and inclusion initiatives have been shown to produce measurable improvements in organizational performance and innovation capacity. Evidence suggests that companies with diverse leadership teams consistently outperform their less diverse peers on key financial metrics. Furthermore, inclusive work environments experience lower rates of employee disengagement and turnover, reducing costly recruitment and training expenditures. Additionally, diverse teams bring a broader range of perspectives to problem-solving, generating more creative and effective solutions to complex challenges. In conclusion, building genuinely inclusive organizations is both an ethical imperative and a proven strategy for sustainable competitive advantage.",
  },
  {
    id: "ai-027",
    label: "ai",
    text: "Civic engagement among young people is a critical determinant of democratic vitality and policy responsiveness. Research suggests that youth who develop habits of political participation during adolescence are significantly more likely to remain engaged civic actors throughout their adult lives. Furthermore, schools that incorporate civic education into their curricula produce graduates who are more informed and active participants in democratic processes. Moreover, lowering the voting age in local elections has been shown to cultivate early civic participation habits among teenagers. In summary, investing in youth civic engagement through education and structural reforms strengthens democratic institutions for future generations.",
  },
  {
    id: "ai-028",
    label: "ai",
    text: "The long-term economic consequences of income inequality demand serious attention from policymakers across the political spectrum. Studies show that highly unequal societies experience slower economic growth, reduced social mobility, and weaker democratic institutions than more equitable nations. Furthermore, the concentration of wealth at the top of the income distribution reduces aggregate consumer demand, limiting economic dynamism and job creation. Additionally, targeted investments in education, healthcare, and housing for low-income populations generate substantial long-term economic returns. In conclusion, addressing structural inequality is not only a matter of social justice but a prerequisite for sustained and broadly shared economic prosperity.",
  },
  {
    id: "ai-029",
    label: "ai",
    text: "Peer mentorship programs in higher education have demonstrated significant positive effects on student retention and academic performance. Evidence indicates that first-generation college students who participate in peer mentoring programs are substantially more likely to persist to graduation than those who do not. Furthermore, mentorship relationships provide invaluable social capital and professional networking opportunities that are particularly beneficial for students from underrepresented backgrounds. Moreover, peer mentors themselves report significant gains in leadership skills and academic confidence through the mentoring experience. In summary, expanding peer mentorship programs represents a high-value strategy for improving educational equity and student success.",
  },
  {
    id: "ai-030",
    label: "ai",
    text: "Antibiotic resistance represents one of the most serious public health threats of the twenty-first century. According to experts, the misuse and overuse of antibiotics in human medicine and agricultural settings has accelerated the emergence of drug-resistant pathogens at an alarming rate. Furthermore, the pipeline of novel antibiotics in development remains insufficient to address the growing burden of resistant infections. Additionally, international coordination of antimicrobial stewardship programs is essential given the inherently cross-border nature of infectious disease transmission. In conclusion, preventing the emergence of a post-antibiotic era requires urgent action on multiple fronts including stewardship, research funding, and global regulatory harmonization.",
  },
  {
    id: "ai-031",
    label: "ai",
    text: "Media literacy education equips citizens with the critical thinking skills necessary to navigate an information environment characterized by abundant misinformation. Studies suggest that individuals trained to evaluate sources critically are significantly more resistant to the persuasive effects of false or misleading content. Furthermore, platforms and educational institutions share a collective responsibility for developing media literacy competencies across all age groups. Moreover, research shows that brief targeted interventions can produce lasting improvements in news consumers' ability to distinguish credible from unreliable information. In summary, media literacy education is an essential component of citizenship preparation in the digital age.",
  },
  {
    id: "ai-032",
    label: "ai",
    text: "Universal basic income proposals have attracted growing attention from economists and policymakers as automation threatens traditional employment models. Evidence suggests that unconditional cash transfers provide recipients with greater economic security and flexibility to pursue education, entrepreneurship, and caregiving activities. Furthermore, pilot programs in various countries have demonstrated that basic income recipients do not reduce their work effort as critics predict. Additionally, the administrative simplicity of universal basic income compared to means-tested benefit programs reduces bureaucratic overhead and eliminates welfare traps. In conclusion, universal basic income merits serious consideration as a policy tool for ensuring economic security in an era of rapid technological change.",
  },
  {
    id: "ai-033",
    label: "ai",
    text: "Ocean conservation has emerged as a critical environmental priority given the essential role marine ecosystems play in sustaining life on Earth. Research indicates that overfishing has severely depleted fish populations in many of the world's most productive marine environments. Furthermore, ocean acidification driven by elevated atmospheric carbon dioxide threatens the coral reef ecosystems that support extraordinary biodiversity. Moreover, the establishment of marine protected areas has demonstrated significant success in allowing depleted fish populations to recover and biodiversity to increase. In summary, protecting ocean ecosystems requires a comprehensive approach combining sustainable fisheries management, pollution reduction, and expansion of marine protected area networks.",
  },
  {
    id: "ai-034",
    label: "ai",
    text: "Early childhood education investments yield among the highest returns of any public policy intervention, according to leading economists. Studies confirm that high-quality preschool programs produce substantial and lasting improvements in cognitive development, school readiness, and long-term educational attainment. Furthermore, children who participate in early education programs demonstrate better health outcomes, higher employment rates, and lower rates of criminal involvement as adults. Additionally, the benefits of early childhood investment are particularly pronounced for children from low-income families, contributing to meaningful reductions in educational inequality. In conclusion, expanding access to high-quality early childhood education is among the most effective strategies available to policymakers seeking to improve social mobility.",
  },
  {
    id: "ai-035",
    label: "ai",
    text: "Transportation electrification offers a viable pathway to significant reductions in urban air pollution and greenhouse gas emissions. Evidence indicates that electric buses produce substantially lower lifetime emissions than their diesel counterparts even when accounting for electricity generation from fossil fuel sources. Furthermore, the operational cost savings associated with electric vehicles reduce the total cost of ownership over the vehicle lifetime. Moreover, transit electrification creates local employment opportunities in maintenance, manufacturing, and charging infrastructure installation. In summary, accelerating the electrification of public transit fleets delivers environmental, economic, and social benefits that make it a compelling investment priority for urban governments.",
  },
  {
    id: "ai-036",
    label: "ai",
    text: "The mental health implications of workplace culture deserve far greater attention from organizational leaders and human resources professionals. Research suggests that toxic workplace environments are a leading cause of burnout, absenteeism, and turnover among employees at all levels. Furthermore, organizations that invest in psychological safety and supportive management practices experience significantly higher levels of employee engagement and productivity. Additionally, mental health benefits and employee assistance programs represent cost-effective investments that generate substantial returns through reduced healthcare costs and improved performance. In conclusion, prioritizing employee mental health is both an ethical responsibility and a demonstrably sound business strategy.",
  },
  {
    id: "ai-037",
    label: "ai",
    text: "Disaster preparedness planning at the community level is a critical determinant of resilience in the face of increasingly frequent extreme weather events. Studies indicate that communities with well-established emergency response plans and trained volunteer networks suffer significantly lower casualty rates during disasters than unprepared communities. Furthermore, investment in resilient infrastructure including flood barriers and firebreaks provides protection that dramatically reduces the economic costs of disaster recovery. Moreover, inclusive preparedness planning that accounts for the specific vulnerabilities of elderly, disabled, and low-income residents ensures that the most vulnerable community members receive adequate protection. In summary, proactive community disaster preparedness represents a wise and cost-effective investment in human safety and economic resilience.",
  },
  {
    id: "ai-038",
    label: "ai",
    text: "The preservation of indigenous languages represents both a cultural imperative and an opportunity to maintain unique ways of knowing and understanding the world. Evidence suggests that the loss of a language represents an irreversible reduction in human cognitive diversity with implications for our collective capacity to address complex challenges. Furthermore, community-led language revitalization programs have demonstrated that endangered languages can be brought back from the brink of extinction when resources and institutional support are committed. Additionally, research confirms that indigenous language learners develop stronger cultural identity and psychological resilience compared to peers who lose connection with their heritage languages. In conclusion, supporting indigenous language preservation serves both the communities whose cultural heritage is at stake and humanity's collective intellectual patrimony.",
  },
  {
    id: "ai-039",
    label: "ai",
    text: "Access to quality legal representation remains deeply unequal across socioeconomic lines, undermining the principle of equal justice under law. Studies show that individuals who cannot afford private attorneys receive substantially worse legal outcomes in civil and criminal proceedings than those with access to competent representation. Furthermore, the underfunding of public defender offices forces overworked attorneys to manage caseloads that make adequate representation impossible. Additionally, technology-enabled legal aid platforms are beginning to expand access to basic legal information and assistance for low-income individuals. In summary, ensuring genuine access to justice for all citizens requires significant investment in legal aid infrastructure and public defender resources.",
  },
  {
    id: "ai-040",
    label: "ai",
    text: "Agricultural technology innovation offers transformative potential for addressing food insecurity while reducing the environmental impact of farming. Evidence indicates that precision agriculture tools enable farmers to optimize input use, significantly reducing water consumption and fertilizer application. Furthermore, drought-resistant crop varieties developed through advanced breeding techniques provide crucial protection for smallholder farmers facing increasingly unpredictable precipitation patterns. Moreover, digital market platforms connecting farmers directly to buyers reduce transaction costs and ensure more equitable distribution of value along agricultural supply chains. In conclusion, targeted investment in agricultural innovation represents a high-leverage strategy for simultaneously advancing food security, farmer welfare, and environmental sustainability.",
  },

  // ── HUMAN SAMPLES ─────────────────────────────────────────────────────────

  {
    id: "hu-001",
    label: "human",
    text: "I've been thinking about this a lot lately, and honestly the whole AI hype cycle feels a bit familiar. Every decade or so there's a new technology that's going to change everything — the internet, blockchain, now this. My uncle runs a small plumbing business in Ohio and he asked me last week whether he needs to \"get ChatGPT.\" I genuinely didn't know what to tell him. The tools are useful, sure, but useful for whom and at what cost? These are questions I don't see answered very often in the breathless coverage.",
  },
  {
    id: "hu-002",
    label: "human",
    text: "Growing up in the Pacific Northwest meant understanding early that weather is not just weather — it's identity. The particular shade of grey that settles over the Cascades in November is different from any grey I've seen elsewhere, and locals can clock it instantly. My grandmother called it \"ceiling weather\" and would make soup whenever it came. Climate scientists have documented the shifts in precipitation patterns across the region over the past forty years — the snowpack measurements at Paradise ranger station tell a stark story — but numbers don't quite capture what it feels like when the familiar grey has been replaced by something drier and stranger.",
  },
  {
    id: "hu-003",
    label: "human",
    text: "The thing nobody tells you about working night shifts in a hospital is how different the institution feels after midnight. The daytime hospital is all controlled urgency and administrative choreography. Night is something else — quieter in the halls but louder in certain rooms, the overhead pages more sparse and therefore more alarming when they come. I spent three years as a night-shift orderly at UCSF Medical Center while finishing my undergrad, and I can say with confidence that no hospital orientation program adequately prepares you for the specific loneliness of four in the morning. You make peace with it or you transfer to days.",
  },
  {
    id: "hu-004",
    label: "human",
    text: "Watching my kids argue about screen time with each other is genuinely funny to me. My eleven-year-old lectures her eight-year-old brother about how too much Minecraft will rot his brain — she heard this, presumably, from me, though I don't remember being quite so dramatic about it. The pediatric guidelines from the American Academy of Pediatrics have shifted several times since my oldest was born; the 2023 recommendations are more nuanced than the old \"no screens under two\" absolutism. I try to follow the spirit of the research rather than any particular rule, which mostly means some days are fine and some days I feel like I'm failing at this.",
  },
  {
    id: "hu-005",
    label: "human",
    text: "There's a particular kind of frustration in trying to explain to someone why a thing that seems simple is actually complicated. I teach introductory statistics at a community college, and the concept of p-values has broken more students than any other topic I've covered in fifteen years. Part of the problem is that we teach the mechanics before the meaning, so students learn to calculate a p-value without ever really understanding what it is or — more importantly — what it isn't. The ASA's 2016 statement on statistical significance tried to address some of the misuse, but it mostly got cited in academic arguments rather than changing how statistics is taught in introductory courses.",
  },
  {
    id: "hu-006",
    label: "human",
    text: "My father emigrated from Oaxaca in 1987 and worked in construction for thirty years. He never learned to love the cold winters in Chicago — after three decades he still muttered about them like a fresh insult. But he built a life there, sent four kids through school, and owns the house outright now. When journalists talk about immigration as an abstract policy question I sometimes want to pull them aside and ask whether they've ever watched someone figure out how to file taxes in a second language, or negotiate a medical bill when your English vocabulary for bureaucratic medicine is limited. The abstraction always loses something.",
  },
  {
    id: "hu-007",
    label: "human",
    text: "I planted a vegetable garden for the first time during the pandemic lockdowns and I want to be clear that I was terrible at it. The zucchini did fine — zucchini always does fine, it's practically a weed — but everything else was a disaster. The tomatoes got blight, the lettuce bolted before I understood what bolting was, and the cucumbers produced three cucumbers before just giving up entirely. My neighbor, who has been gardening for forty years and maintains an extraordinary half-acre plot, watched my efforts with what I can only describe as diplomatic concern. She gave me a copy of Elliot Coleman's The New Organic Grower and didn't say anything else, which I respected.",
  },
  {
    id: "hu-008",
    label: "human",
    text: "The economics of rural hospitals are genuinely grim and getting grimmer. Since 2010, over 140 rural hospitals have closed in the United States according to the Chartis Center for Rural Health. The reasons are layered — thin margins in Medicare reimbursement, difficulty recruiting specialists, the loss of population that reduces patient volume. In the county where I grew up in western Kentucky, the nearest hospital is now forty-five minutes away. That's fine on a clear afternoon; it's a different calculation at 3am in winter with a chest pain patient who's already been delayed by icy roads. Distance from emergency care is a mortality predictor that doesn't show up much in national health policy debates.",
  },
  {
    id: "hu-009",
    label: "human",
    text: "Something nobody told me about having a small business is how much of the work is just keeping track of things. My wife and I run a letterpress print shop out of our garage in Austin — we make wedding invitations, business cards, event programs, that kind of thing — and a substantial portion of my week is just paper. Invoices, proofs, supply orders, tax documents, correspondence with clients who have changed their minds about the paper stock four times. We use QuickBooks and Google Workspace and a paper calendar on the wall and it still feels like we're one dropped ball away from chaos. The romantic idea of the artisan craft business and the unglamorous reality of the artisan craft business have only partial overlap.",
  },
  {
    id: "hu-010",
    label: "human",
    text: "I've been reading about the history of urban renewal projects in the US and it's honestly hard to get through without some anger. Robert Caro's documentation of how Robert Moses systematically demolished working-class Black and Puerto Rican neighborhoods in New York to build freeways and housing projects is not easy reading, but it should be required. The language of planning documents from that era is fascinatingly sanitized — neighborhoods are described as \"blighted\" in ways that mean, if you read carefully, that they are occupied by people the planners would prefer to move. The physical scars are still visible in cities across the country if you know where to look.",
  },
  {
    id: "hu-011",
    label: "human",
    text: "The first time I tried to explain blockchain to my mother she looked at me with the specific patience she reserves for when she thinks I'm wasting her time. And honestly, looking back, I don't think she was wrong. I spent about a year genuinely excited about the technology — this was 2017, so I was in good company — before slowly realizing that most of the problems it was supposed to solve had either already been solved, or were better solved by other means, or weren't really the problems people actually had. There are real applications. But the ratio of real application to hype has not been flattering.",
  },
  {
    id: "hu-012",
    label: "human",
    text: "My high school history teacher, Mr. Okonkwo, had a rule: you could not say that something \"caused\" something else without explaining the mechanism. It sounds simple but it completely changed how I read. Every time I see a headline claiming X causes Y, I now automatically ask: through what pathway, measured how, over what timeframe, controlling for what confounds? The habit has made me a slow reader of news and a suspicious one, which is occasionally inconvenient at parties but I think on the whole has served me well. He taught for thirty years at Washington High in Milwaukee and I hope he knows what that habit is worth.",
  },
  {
    id: "hu-013",
    label: "human",
    text: "I went to see a Cormac McCarthy reading in 2005 at the Santa Fe Institute when I was twenty-two and didn't fully appreciate what I was watching. He was already in his seventies, slow-moving, minimal with words in person in a way that felt consistent with the prose. He read from No Country for Old Men, which hadn't been published yet, and took almost no questions. What I remember most is that the room was absolutely silent in a way that rooms almost never are — not a held-breath silence but an attending silence, like everyone had agreed without discussion to be very still. I've been to a lot of readings since and haven't felt that particular quality again.",
  },
  {
    id: "hu-014",
    label: "human",
    text: "Persuading anyone in a family to change a health behavior is, I've discovered, almost exactly as hard as the behavioral economics literature suggests it should be. My father-in-law has Type 2 diabetes and a deep commitment to a daily glass of orange juice that his cardiologist has asked him, politely, to eliminate. We've tried explaining glycemic load. We've tried substituting lower-sugar alternatives. We've tried simply not buying orange juice, which resulted in a Special Purchase of orange juice. At some point the behavioral science literature and the lived experience of loving an actual stubborn person in an actual family start to diverge in ways that the academic papers don't quite capture.",
  },
  {
    id: "hu-015",
    label: "human",
    text: "There is something specifically dispiriting about calling a government agency and being told that the information you need is on a form that no longer exists because the agency reorganized in 2019 and the new form is different and the person on the phone is not quite sure which form it is now but suggests you try the website. I have spent more time than I want to admit navigating government websites for various purposes and have concluded that they were designed by committees with deep structural disagreements about whether the primary user is a citizen trying to accomplish something or an auditor trying to verify that a process was followed.",
  },
  {
    id: "hu-016",
    label: "human",
    text: "My running group meets at 5:45am on Tuesdays and Thursdays and I have been doing this for six years now which means I have approximately six hundred mornings of evidence about what a 5:45am run does for a person. It is generally good. Not always — there are stretches in February when it takes a specific kind of willpower to get out of a warm bed — but across the full distribution of mornings the answer is clearly positive. The social aspect matters more than I expected when I started. I could run alone, and sometimes do, but the conversations that happen at mile three when everyone is too tired for pretense are a strange and reliable source of connection.",
  },
  {
    id: "hu-017",
    label: "human",
    text: "I grew up in a neighborhood that gentrified while I was watching it. The coffee shop where I had my first job as a barista at sixteen is now a concept store selling $400 sneakers. The Greek restaurant two blocks away, where the owner knew everyone by name, closed in 2014 and is now a location of a ramen chain. These changes are individually comprehensible — the neighborhood became more expensive, businesses that served low-margin customers couldn't make rent, higher-margin businesses moved in. The comprehensibility doesn't make it less strange to walk through a place you remember as something else.",
  },
  {
    id: "hu-018",
    label: "human",
    text: "Reading about the Apollo program when you're a certain kind of kid — the kind who checks out the same three space books from the library repeatedly — creates an unrealistic benchmark for what human ambition looks like. The specificity of the technical achievement is still astonishing to me: they navigated to the moon using a computer with 4KB of RAM and guidance algorithms hand-programmed by a team at MIT. Margaret Hamilton, the software lead, fought to have her team's work recognized as \"software engineering\" at a time when that wasn't a widely accepted term. The bureaucratic battle to have her discipline taken seriously ran parallel to the technical one, which feels like a very human way to do extraordinary things.",
  },
  {
    id: "hu-019",
    label: "human",
    text: "My daughter asked me last month why we have rules about what you can say on social media and not rules about what you can say in person. This is a nine-year-old's question and it is also, it turns out, a question that first amendment scholars and platform policy teams find genuinely difficult. The short answer I gave her — that the internet goes to everyone at once and a conversation only goes to the people in it — satisfied her temporarily but left me thinking about it for days. The doctrinal distinctions between a common carrier and an editorial publisher and a private club were not designed with TikTok in mind.",
  },
  {
    id: "hu-020",
    label: "human",
    text: "I've been going to the same barbershop on Delmar Boulevard for twelve years. The owner, Darius, immigrated from Eritrea in 2003 and learned his trade from his uncle, who learned it in Asmara. There's a particular quality to the conversation at Darius's shop — it moves between topics without agenda, loops back to things mentioned an hour earlier, includes whoever walks in from the neighborhood. It's become clear to me over twelve years that the shop functions as a kind of informal social infrastructure for a particular slice of North St. Louis. I don't know what happens to that function when Darius eventually retires, and I don't think he knows either.",
  },
  {
    id: "hu-021",
    label: "human",
    text: "Freelancing for the past eight years has taught me that the word \"flexible\" in employment contexts is doing a lot of work that it shouldn't have to. Yes, technically I can structure my day however I want. But I also work on weekends regularly, rarely take a full vacation, experience health insurance as a persistent low-grade anxiety, and have precisely zero paid sick days. The freedom is real. But freedom and security are not the same thing, and the people who promote flexible work as an unambiguous improvement tend to be people who already have security and are adding freedom on top of it.",
  },
  {
    id: "hu-022",
    label: "human",
    text: "Some of the most useful things I've read about education came from people who are not education researchers. Richard Feynman on the distinction between knowing the name of something and actually understanding it. John Holt on how children learn versus how schools think children learn. Simone Weil on attention as a moral practice. None of these have been adopted wholesale into teacher training programs, as far as I can tell, though versions of Feynman's formulation (now called the Feynman Technique by productivity YouTubers) have achieved wide circulation in a somewhat flattened form. The distance between a genuine insight about learning and a pedagogical practice is longer than it should be.",
  },
  {
    id: "hu-023",
    label: "human",
    text: "The summer I spent trail crew in the Cascades taught me things about work and weather that I didn't know I was missing. Trail crew for the Forest Service means early mornings, physical labor, rain whether or not you wanted rain, and the specific democratic logic of a crew that has to function or the work doesn't get done. Our crew lead, a woman named Terry who'd been doing this for eighteen seasons, operated by a principle I've never heard stated better anywhere: \"If you think the weather is a problem, you're in the wrong job.\" It wasn't a dismissal of difficulty. It was something closer to a philosophy of adaptation.",
  },
  {
    id: "hu-024",
    label: "human",
    text: "There's a paper from 2012 in Psychological Science by Silvia, Martin, and Nusbaum on the relationship between openness to experience and musical training that I've assigned in courses several times. The finding — roughly that musical training strengthens the association between openness and creativity — is interesting enough, but what I actually find useful about the paper is the methods section, which models careful operationalization of a slippery concept in a way that undergraduate researchers often struggle with. The content and the method are both teaching tools, which doesn't happen as often as you'd hope in a course reading list.",
  },
  {
    id: "hu-025",
    label: "human",
    text: "My first boss out of college was a disorganized, brilliant, occasionally infuriating woman named Linda who ran a small environmental consulting firm in Portland. She operated on the theory that the best way to develop someone's skills was to give them work they were not quite ready for and then be available to answer questions. This produced panic, followed by competence, followed by a kind of confidence that you can't get any other way. I've tried to adopt this philosophy as a manager myself with mixed results — the gap between \"not quite ready for\" and \"completely overwhelmed by\" turns out to require careful calibration that Linda had and I'm still working on.",
  },
  {
    id: "hu-026",
    label: "human",
    text: "The public transit system in Bogotá, particularly the TransMilenio BRT network, gets cited a lot in urban planning literature as an example of rapid transit done well, and having ridden it during a conference trip in 2018 I can say that the reality is more complicated than the case studies suggest. The system is genuinely impressive in terms of coverage and speed. It is also genuinely unpleasant during rush hour in ways that any Bogotano will tell you about immediately and at length. The gap between what a transportation system achieves in aggregate and what it feels like from inside a crowded articulated bus at 7:30am is not always captured in the academic literature.",
  },
  {
    id: "hu-027",
    label: "human",
    text: "I've been going back to read the actual text of Keynes recently — not the textbook version of Keynes, not what economic commentators say Keynes said, but the actual General Theory from 1936. It is a strange and difficult book that its author admitted was not written well. The ideas it contains about the relationship between uncertainty and investment, and about why economies can remain stuck at less than full employment for extended periods, are genuinely radical and not fully captured in IS-LM models. Paul Davidson has spent fifty years arguing this point to the economics profession with limited success, which is its own kind of interesting story.",
  },
  {
    id: "hu-028",
    label: "human",
    text: "I learned to cook from my grandmother, which means I learned to cook in a system that has no written recipes. She operates by intuition and adjustment — a handful of this, enough water to cover, cook it until it smells right. The dishes she makes are extraordinary and I have been trying to reverse-engineer them for a decade. The cardamom rice that she makes for special occasions has defeated me four times, each time producing something plausible but definitively not right in a way I can taste but not describe. She finds my frustration baffling. \"Just taste it,\" she says, which is exactly the advice that would be helpful if I already knew what I was tasting for.",
  },
  {
    id: "hu-029",
    label: "human",
    text: "There's a specific challenge in science communication that I don't think gets enough attention: the difference between a result that is statistically significant and a result that matters. A study can find a statistically significant effect of mindfulness meditation on cortisol levels — p < 0.05, properly reported — and that study can tell you essentially nothing about whether you should meditate. Effect sizes matter. The population studied matters. Whether the measurement captures what you actually care about matters. The pipeline from \"a study found\" to \"therefore you should\" requires many steps that newspaper coverage almost never includes, which is a structural feature of how science journalism works, not a personal failing of any individual reporter.",
  },
  {
    id: "hu-030",
    label: "human",
    text: "I lived in rural Vermont for two years while working on a conservation project and what I remember most is not the landscape, which was beautiful, but the particular granularity of local knowledge. The man who sold us firewood knew which woodlot had been logged in what year and which species were moving into which areas as the climate changed. The woman who maintained the town road understood the drainage patterns of every culvert in the township from memory. This kind of accumulated local knowledge is invisible in aggregate statistics but is doing enormous work in any functioning place, and I don't know what happens to it when the people who carry it stop being around.",
  },
  {
    id: "hu-031",
    label: "human",
    text: "My approach to reading philosophy is probably not academically defensible. I read it slowly, with a pencil, and I'm willing to stop and think for a long time about a single sentence before going on. This means I read slowly — it took me most of a year to get through the Critique of Pure Reason, which is probably embarrassing — but it also means I actually have things to say about what I've read. The tradeoff between range and depth in intellectual life is real and I've made a choice about it, even if that choice means I will never be the person at a party who has opinions about the secondary literature.",
  },
  {
    id: "hu-032",
    label: "human",
    text: "My grandmother kept a garden until she was eighty-three, which is impressive by any measure but particularly impressive if you know that she lived in a climate that made gardening genuinely difficult — late frosts in May, early frosts in September, clay soil that set like concrete in summer. She grew what worked under those conditions: potatoes, kale, beets, a tenacious row of dill. She did not try to grow things that didn't work. I've been thinking about this lately as a philosophy of adaptation rather than just a farming practice — work with what the conditions actually are, not the conditions you wish you had.",
  },
  {
    id: "hu-033",
    label: "human",
    text: "Being the parent of a kid with a learning disability has changed how I think about expertise in a fairly fundamental way. Before, I broadly trusted doctors and specialists to know what they were doing. After — after spending three years navigating an IEP process for my son, reading the actual research literature on reading interventions rather than accepting what the school district told me, and discovering that what I was told and what the evidence said were sometimes in different zip codes — I have a more complicated relationship with professional expertise. The experts are usually right, and usually worth listening to, but \"usually\" and \"always\" are different words.",
  },
  {
    id: "hu-034",
    label: "human",
    text: "I was a terrible athlete in high school, which meant I spent a lot of time on the bench watching athletic ability from the outside. What I noticed is that the best athletes didn't seem to be trying as hard as everyone else. This is, I've since learned, actually true — skilled movement is characterized by reduced muscular effort and more efficient motor patterns — but at the time I experienced it as something more mysterious and unfair. My basketball coach, a practical man named Coach Prewitt, explained it as \"economy,\" which is the right word but didn't help me at fifteen. Some things you have to understand after the fact.",
  },
  {
    id: "hu-035",
    label: "human",
    text: "There's a pub in Edinburgh called Milne's Bar that was apparently the gathering place for Scottish poets in the 1950s and 60s — Hugh MacDiarmid drank there, and Norman MacCaig, and others whose names I knew from anthologies. When I visited in 2019 it was a completely normal pub with a completely normal pub atmosphere and a clientele that showed no awareness of the literary history. I found this somehow exactly right. The place where extraordinary things happened is allowed to become ordinary again, and the ordinariness is not a failure but a kind of completion.",
  },
  {
    id: "hu-036",
    label: "human",
    text: "The thing that surprised me most about living abroad — I spent two years in Berlin in my late twenties — was not the language or the culture but the specific quality of homesickness I experienced. I didn't miss specific things so much as miss the texture of familiar things, the way light looks in a particular neighborhood you know by heart, the smell of a specific grocery store, the sounds that constitute background noise in a place where you grew up. These are things that don't appear in any description of culture shock and don't resolve with practical adaptation — they're just there, at irregular intervals, for as long as you're away.",
  },
  {
    id: "hu-037",
    label: "human",
    text: "I've been volunteering with a prison literacy program for the past four years and I want to be precise about what I've observed, because imprecision in this context feels dishonest. The men I've worked with are not uniformly eager students being tragically failed by an indifferent system. Some are. Others are bored and would rather be anywhere else. Some have serious learning challenges that were never addressed before incarceration and won't be adequately addressed now. The program does genuine good — I've seen men go from functionally illiterate to reading novels in six months, which is one of the most striking things I've witnessed — but the good is partial and complicated, not redemptive in the clean way that fundraising materials suggest.",
  },
  {
    id: "hu-038",
    label: "human",
    text: "My mechanic, a taciturn man named Ron who has been working on cars in our neighborhood for thirty years, has a diagnostic approach that I've come to think of as a model for a certain kind of expertise. He listens first — literally listens to the car running — before he looks at anything or connects any equipment. He asks what you noticed and when you noticed it. He doesn't run tests until he has a hypothesis. His bill is lower than the dealership and his diagnoses are almost always right the first time. I've tried to figure out if what he does has a name in the literature on expert cognition. It's close to what Gary Klein calls recognition-primed decision making, but it's also just thirty years of paying attention.",
  },
  {
    id: "hu-039",
    label: "human",
    text: "The environmental impact statement for the highway expansion project in my county runs to 847 pages. I know this because I read most of it as part of a citizens' group opposing the project. The document is written in a specific bureaucratic genre that is interesting to analyze if you're in the right mood: it is technically transparent about nearly everything while being practically impenetrable to anyone not already expert in environmental law and traffic modeling. The conclusion — that the project will \"not result in significant environmental impacts\" given the proposed mitigation measures — is technically accurate and also, if you understand the baseline conditions and what \"significant\" means under NEPA, not reassuring.",
  },
  {
    id: "hu-040",
    label: "human",
    text: "I've been playing chess since I was seven, which means I have been losing at chess for about thirty-five years, with occasional interruptions for winning. What the game has taught me, above all else, is that the gap between understanding a principle and applying it correctly under time pressure is an enormous gap that takes an enormous amount of practice to close. I can articulate the importance of controlling the center, avoiding premature queen development, not moving the same piece twice in the opening. I can articulate these things and then, under the clock, do none of them. Understanding and performance are related but they are not the same thing, and most of education acts as if they are.",
  },
];
