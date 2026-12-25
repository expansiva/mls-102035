/// <mls fileReference="_102035_/l2/solution/plan/registerTexts.ts" enhancement="_blank"/>

/**
 * The standard sentences of a register, by language. A finished module imports nothing from here: the agent
 * that generates it reads the table and writes the sentences into the module.
 */

import type { PlanRegisterMisfitReason, PlanRegisterPlatformFieldName } from '/_102035_/l2/solution/plan/registers.js';
import type { RegisterErrorCode } from '/_102035_/l2/solution/plan/types.js';

export interface PlanRegisterTexts {
  /** The name of the Settings page in the menu. */
  settingsLabel: string;
  /** The title and the description of the in-use field the code writes on a record. */
  inUseTitle: string;
  inUseDescription: string;
  /** The title and the description the code writes on a field the platform requires. */
  platformFields: Record<PlanRegisterPlatformFieldName, { title: string; description: string }>;
  /** The titles of what is inside the privacy consent. */
  consentFields: Record<'consentedAt' | 'consentVersion' | 'channel', string>;
  /** The ways a consent is obtained, by the value the record keeps. */
  consentChannels: Record<'web-signup' | 'paper-form' | 'whatsapp' | 'verbal', string>;
  /** What a log line says when the rules of a register did not come. */
  rulesMissing: string;
  /** The refusal of a person who needs the privacy consent and came without it. */
  consentRequired: string;
  /** The refusal of a record that exists and is inactive in the organization. */
  inactiveInOrganization: string;
  /** The same, on a register that already had rules: those go on. */
  rulesKept: string;
  /** The question before deleting, on `crud`. */
  confirmDelete: string;
  errors: Record<RegisterErrorCode, string>;
  /** What a log line says of what stayed out. */
  misfits: Record<PlanRegisterMisfitReason, string>;
}

const TEXTS: Readonly<Record<'en' | 'pt' | 'es', PlanRegisterTexts>> = {
  en: {
    settingsLabel: 'Settings',
    platformFields: {
      name: { title: 'Name', description: 'Required by the platform: without it the record is refused.' },
      countryCode: { title: 'Country', description: 'Required by the platform: without it the record is refused.' },
      status: { title: 'Status', description: 'Required by the platform: without it the screen cannot tell that a record is inactive in the organization.' },
      privacyConsent: { title: 'Privacy consent', description: 'Required by the platform: without it a person from Brazil or the European Union is refused.' },
      legalName: { title: 'Legal name', description: 'Required by the platform: without it a company is refused.' },
    },
    consentFields: { consentedAt: 'Consent date', consentVersion: 'Privacy policy version of the organization', channel: 'How it was obtained' },
    consentChannels: { 'web-signup': 'Web sign-up', 'paper-form': 'Signed paper form', whatsapp: 'WhatsApp', verbal: 'Verbal' },
    consentRequired: 'Fill in the privacy consent: it is required for people from Brazil or the European Union.',
    inactiveInOrganization: 'This record is inactive in the organization and cannot be used. Ask whoever keeps the organization records to reactivate it.',
    inUseTitle: 'In use',
    inUseDescription: 'Whether the record is in use. The settings screen changes it.',
    rulesMissing: 'The rules of this register were not written: it works without them.',
    rulesKept: 'The new rules of this register were not written: the previous ones still apply.',
    confirmDelete: 'Delete this record? It is erased and cannot be brought back.',
    errors: {
      REGISTER_REQUIRED: 'Fill in this field.',
      REGISTER_INVALID: 'This value is not valid.',
      REGISTER_DUPLICATE: 'There is already a record with this value.',
      REGISTER_CHANGED: 'Someone else changed this record. Open it again.',
      REGISTER_NOT_FOUND: 'This record no longer exists.',
      REGISTER_POINTED_AT: 'This record is in use by others and cannot be deleted.',
      REGISTER_ALREADY_HERE: 'This record is already registered here.',
      REGISTER_RULE: 'A rule does not allow this.',
    },
    misfits: {
      loginPerson: 'This register was not built: the person is chosen among the users who sign in.',
      contact: 'Phone and e-mail cannot be filled in here yet.',
      objectList: 'A list of items inside the record cannot be filled in here yet.',
      unsupportedField: 'This field cannot be filled in here yet.',
      secretField: 'A protected field cannot be filled in here yet.',
      externalRecord: 'This register was not built: the record lives in another system.',
      noEntity: 'This register was not built: its record is not described.',
      secondKeeper: 'This register has more than one keeper: only the first one keeps it.',
      mdmDelete: 'This register was not built: a record of the organization is never deleted.',
      noDisplay: 'This register was not built: nothing identifies the record to the person.',
      noGrant: 'This register was not built: whoever keeps it has no access to the records of the organization.',
      deniedField: 'The access of whoever keeps the register denies this field: it is not shown here.',
      hiddenField: 'The access of whoever keeps the register does not name this field; it is shown because it must be filled in.',
      noReferenceGrant: 'Whoever keeps the register has no access to the records of this field: it is not shown here.',
      platformField: 'The platform requires this data and the register does not ask for it: records may be refused.',
    },
  },
  pt: {
    settingsLabel: 'Configurações',
    platformFields: {
      name: { title: 'Nome', description: 'Exigido pela plataforma: sem ele o registro é recusado.' },
      countryCode: { title: 'País', description: 'Exigido pela plataforma: sem ele o registro é recusado.' },
      status: { title: 'Situação', description: 'Exigido pela plataforma: sem ele a tela não sabe que um registro está inativo na organização.' },
      privacyConsent: { title: 'Consentimento de privacidade', description: 'Exigido pela plataforma: sem ele é recusado quem é do Brasil ou da União Europeia.' },
      legalName: { title: 'Razão social', description: 'Exigido pela plataforma: sem ela a empresa é recusada.' },
    },
    consentFields: { consentedAt: 'Data do consentimento', consentVersion: 'Versão da política de privacidade da organização', channel: 'Forma de obtenção' },
    consentChannels: { 'web-signup': 'Cadastro na web', 'paper-form': 'Papel assinado', whatsapp: 'WhatsApp', verbal: 'Verbal' },
    consentRequired: 'Informe o consentimento de privacidade: ele é exigido para quem é do Brasil ou da União Europeia.',
    inactiveInOrganization: 'Este registro está inativo na organização e não pode ser usado. Peça a quem cuida do cadastro da organização para reativá-lo.',
    inUseTitle: 'Em uso',
    inUseDescription: 'Se o registro está em uso. Quem muda é a tela de Configurações.',
    rulesMissing: 'As regras próprias deste cadastro não foram escritas: ele funciona sem elas.',
    rulesKept: 'As regras novas deste cadastro não foram escritas: valem as de antes.',
    confirmDelete: 'Excluir este registro? Ele é apagado e não volta.',
    errors: {
      REGISTER_REQUIRED: 'Preencha este campo.',
      REGISTER_INVALID: 'Este valor não é válido.',
      REGISTER_DUPLICATE: 'Já existe um registro com este valor.',
      REGISTER_CHANGED: 'Outra pessoa alterou este registro. Abra de novo.',
      REGISTER_NOT_FOUND: 'Este registro não existe mais.',
      REGISTER_POINTED_AT: 'Este registro é usado por outros e não pode ser excluído.',
      REGISTER_ALREADY_HERE: 'Este registro já está cadastrado aqui.',
      REGISTER_RULE: 'Uma regra não permite isto.',
    },
    misfits: {
      loginPerson: 'Este cadastro não foi montado: a pessoa é escolhida entre os usuários que entram no sistema.',
      contact: 'Telefone e e-mail ainda não podem ser preenchidos aqui.',
      objectList: 'Uma lista de itens dentro do registro ainda não pode ser preenchida aqui.',
      unsupportedField: 'Este campo ainda não pode ser preenchido aqui.',
      secretField: 'Um campo protegido ainda não pode ser preenchido aqui.',
      externalRecord: 'Este cadastro não foi montado: o registro fica em outro sistema.',
      noEntity: 'Este cadastro não foi montado: o registro dele não está descrito.',
      secondKeeper: 'Este cadastro tem mais de um responsável: só o primeiro o mantém.',
      mdmDelete: 'Este cadastro não foi montado: registro da organização nunca é excluído.',
      noDisplay: 'Este cadastro não foi montado: nada identifica o registro para a pessoa.',
      noGrant: 'Este cadastro não foi montado: quem o mantém não tem acesso aos registros da organização.',
      deniedField: 'O acesso de quem mantém o cadastro nega este campo: ele não aparece aqui.',
      hiddenField: 'O acesso de quem mantém o cadastro não cita este campo; ele aparece porque precisa ser preenchido.',
      noReferenceGrant: 'Quem mantém o cadastro não tem acesso aos registros deste campo: ele não aparece aqui.',
      platformField: 'A plataforma exige este dado e o cadastro não o pede: registros podem ser recusados.',
    },
  },
  es: {
    settingsLabel: 'Configuración',
    platformFields: {
      name: { title: 'Nombre', description: 'Exigido por la plataforma: sin él el registro se rechaza.' },
      countryCode: { title: 'País', description: 'Exigido por la plataforma: sin él el registro se rechaza.' },
      status: { title: 'Situación', description: 'Exigido por la plataforma: sin él la pantalla no sabe que un registro está inactivo en la organización.' },
      privacyConsent: { title: 'Consentimiento de privacidad', description: 'Exigido por la plataforma: sin él se rechaza a quien es de Brasil o de la Unión Europea.' },
      legalName: { title: 'Razón social', description: 'Exigido por la plataforma: sin ella la empresa se rechaza.' },
    },
    consentFields: { consentedAt: 'Fecha del consentimiento', consentVersion: 'Versión de la política de privacidad de la organización', channel: 'Forma de obtención' },
    consentChannels: { 'web-signup': 'Registro en la web', 'paper-form': 'Papel firmado', whatsapp: 'WhatsApp', verbal: 'Verbal' },
    consentRequired: 'Informe el consentimiento de privacidad: es obligatorio para personas de Brasil o de la Unión Europea.',
    inactiveInOrganization: 'Este registro está inactivo en la organización y no se puede usar. Pida a quien lleva los registros de la organización que lo reactive.',
    inUseTitle: 'En uso',
    inUseDescription: 'Si el registro está en uso. Lo cambia la pantalla de Configuración.',
    rulesMissing: 'Las reglas propias de este registro no se escribieron: funciona sin ellas.',
    rulesKept: 'Las reglas nuevas de este registro no se escribieron: siguen las anteriores.',
    confirmDelete: '¿Eliminar este registro? Se borra y no se puede recuperar.',
    errors: {
      REGISTER_REQUIRED: 'Complete este campo.',
      REGISTER_INVALID: 'Este valor no es válido.',
      REGISTER_DUPLICATE: 'Ya existe un registro con este valor.',
      REGISTER_CHANGED: 'Otra persona cambió este registro. Ábralo de nuevo.',
      REGISTER_NOT_FOUND: 'Este registro ya no existe.',
      REGISTER_POINTED_AT: 'Otros registros usan este y no se puede eliminar.',
      REGISTER_ALREADY_HERE: 'Este registro ya está dado de alta aquí.',
      REGISTER_RULE: 'Una regla no lo permite.',
    },
    misfits: {
      loginPerson: 'Este registro no se armó: la persona se elige entre los usuarios que inician sesión.',
      contact: 'Teléfono y correo todavía no se pueden completar aquí.',
      objectList: 'Una lista de elementos dentro del registro todavía no se puede completar aquí.',
      unsupportedField: 'Este campo todavía no se puede completar aquí.',
      secretField: 'Un campo protegido todavía no se puede completar aquí.',
      externalRecord: 'Este registro no se armó: el dato está en otro sistema.',
      noEntity: 'Este registro no se armó: su dato no está descrito.',
      secondKeeper: 'Este registro tiene más de un responsable: solo el primero lo mantiene.',
      mdmDelete: 'Este registro no se armó: un registro de la organización nunca se elimina.',
      noDisplay: 'Este registro no se armó: nada identifica el dato para la persona.',
      noGrant: 'Este registro no se armó: quien lo mantiene no tiene acceso a los registros de la organización.',
      deniedField: 'El acceso de quien mantiene el registro niega este campo: no aparece aquí.',
      hiddenField: 'El acceso de quien mantiene el registro no menciona este campo; aparece porque hay que completarlo.',
      noReferenceGrant: 'Quien mantiene el registro no tiene acceso a los registros de este campo: no aparece aquí.',
      platformField: 'La plataforma exige este dato y el registro no lo pide: puede haber registros rechazados.',
    },
  },
};

/** `pt-BR` reads as `pt`; a language with no texts, or none, is English. */
export function planRegisterTexts(userLanguage: string): PlanRegisterTexts {
  const tag = userLanguage.trim().toLowerCase().split('-')[0];
  return tag === 'pt' || tag === 'es' ? TEXTS[tag] : TEXTS.en;
}
