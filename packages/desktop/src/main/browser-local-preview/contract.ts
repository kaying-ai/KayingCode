export interface BrowserLocalPreviewContract {
  /** 仅可信宿主调用；校验文件后授权其目录。非 file URL 原样返回，不授予新权限。 */
  resolveNavigation(url: string): Promise<string>;
  /** 每次请求重新校验签名和真实路径；无写入能力，不发出业务事件。 */
  respond(request: Request): Promise<Response>;
  /** 验签并校验文件身份后还原源 HTML 的 file URL；非预览地址、伪造、越界或非 HTML 返回 null。 */
  sourceUrl(url: string): Promise<string | null>;
}
