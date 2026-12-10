export interface ScoreCategoryItem {
  category: string;
  score: number;
  maxPoints: number;
  evidence: string;
}

export interface SkillInsight {
  skill: string;
  relevance: string;
}

export interface KeywordAnalysisItem {
  keyword: string;
  present: boolean;
  context: string;
}

export interface ImprovementSuggestion {
  area: string;
  title: string;
  recommendation: string;
  priority: 'High' | 'Medium' | 'Low';
}

export interface ResumeKeyTip {
  id: number;
  title: string;
  priority: 'High' | 'Medium' | 'Low';
  whatToImprove: string;
  whyItMatters: string;
  howToImprove: string[];
  example?: string;
}

export interface RewrittenBulletPoint {
  context: string;
  improvedBullet: string;
  rationale: string;
}

export interface ActionVerbRecommendation {
  category: string;
  verbs: string[];
}

export interface ImprovedResumeContent {
  professionalSummary: string;
  rewrittenBullets: RewrittenBulletPoint[];
  actionVerbs: ActionVerbRecommendation[];
}

export interface CareerAnalysisReport {
  id: string;
  createdAt: string;
  resumeFileName: string;
  resumeSource: 'upload' | 'pasted';
  targetJobTitle: string;
  companyName: string;
  resumeReadinessScore: number;
  jobMatchScore: number;
  readinessBreakdown: ScoreCategoryItem[];
  jobMatchBreakdown: ScoreCategoryItem[];
  executiveSummary: string;
  strengths: string[];
  matchedSkills: SkillInsight[];
  missingSkills: SkillInsight[];
  recommendedSkills: SkillInsight[];
  keywords: KeywordAnalysisItem[];
  improvementSuggestions: ImprovementSuggestion[];
  keyTips?: ResumeKeyTip[];
  improvedContent: ImprovedResumeContent;
  redactedItemsCount: number;
  ownerUserId?: string;
}

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface ExtractResumeResponse {
  text: string;
  fileName: string;
  fileSize: number;
  characterCount: number;
  wordCount: number;
  redactedItemsCount: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}
