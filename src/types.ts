/**
 * 解析后的专利文档结构
 */
export interface Patent {
  /** 基本著录信息 */
  bibliographic: BibliographicData;
  /** 摘要 */
  abstract?: string;
  /** 权利要求 */
  claims: Claim[];
  /** 说明书 */
  description?: Description;
  /** 附图文件引用 */
  drawings: Drawing[];
  /** 原始XML元数据 */
  meta: PatentMeta;
}

/**
 * 著录信息
 */
export interface BibliographicData {
  /** 发明名称 */
  title: string;
  /** 发明名称（英文） */
  titleEn?: string;
  /** 申请号 */
  applicationNumber: string;
  /** 申请日 */
  applicationDate: string;
  /** 公开/公告号 */
  publicationNumber: string;
  /** 公开/公告日 */
  publicationDate: string;
  /** 专利类型：发明公开A / 发明授权B / 实用新型U / 外观设计S */
  kind: string;
  /** IPC 分类号列表 */
  ipcClassifications: string[];
  /** CPC 分类号列表 */
  cpcClassifications: string[];
  /** 申请人 */
  applicants: Entity[];
  /** 发明人 */
  inventors: string[];
  /** 代理机构 */
  agency?: string;
  /** 代理人 */
  agents: string[];
  /** 优先权信息 */
  priorities: PriorityData[];
}

/**
 * 申请人/权利人实体
 */
export interface Entity {
  name: string;
  address?: string;
  country?: string;
}

/**
 * 优先权
 */
export interface PriorityData {
  country: string;
  docNumber: string;
  date: string;
}

/**
 * 权利要求
 */
export interface Claim {
  /** 权项号 */
  num: number;
  /** 权利要求类型 */
  type: 'independent' | 'dependent';
  /** 权利要求正文 */
  text: string;
  /** 从属引用的权项号 */
  dependsOn?: number;
}

/**
 * 说明书
 */
export interface Description {
  /** 技术领域 */
  technicalField: string[];
  /** 背景技术 */
  backgroundArt: string[];
  /** 发明内容 */
  disclosure: string[];
  /** 附图说明 */
  drawingsDescription: string[];
  /** 具体实施方式 */
  embodiments: string[];
}

/**
 * 附图
 */
export interface Drawing {
  /** 图号 */
  figureNumber: string;
  /** 图片文件引用 */
  file?: string;
  /** 图片格式 */
  format?: string;
}

/**
 * XML元数据
 */
export interface PatentMeta {
  /** 来源数据库 */
  source: 'cnipa' | 'wipo' | 'epo' | 'unknown';
  /** 文档语言 */
  lang: string;
  /** 国家代码 */
  country: string;
  /** DTD版本 */
  dtdVersion?: string;
  /** 文件名 */
  fileName?: string;
  /** 生产日期 */
  dateProduced?: string;
}

/**
 * 解析选项
 */
export interface ParserOptions {
  /** 是否解析说明书全文（大文件时可关闭以提速） */
  parseDescription?: boolean;
  /** 是否解析权利要求 */
  parseClaims?: boolean;
  /** 是否提取附图引用 */
  parseDrawings?: boolean;
  /** 文本清洗：去除多余空白 */
  trimText?: boolean;
}

/**
 * 批量解析结果
 */
export interface BatchParseResult {
  /** 成功解析的专利 */
  patents: Patent[];
  /** 解析失败的文件 */
  errors: { file: string; error: string }[];
  /** 统计信息 */
  stats: {
    total: number;
    success: number;
    failed: number;
    elapsed: number;
  };
}
