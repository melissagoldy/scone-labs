import { LightningElement, wire } from 'lwc';
import getCompletedSessions from '@salesforce/apex/WorkoutCalendarController.getCompletedSessions';
import getPlannedWorkouts from '@salesforce/apex/WorkoutCalendarController.getPlannedWorkouts';
import savePlannedWorkout from '@salesforce/apex/WorkoutCalendarController.savePlannedWorkout';
import deletePlannedWorkout from '@salesforce/apex/WorkoutCalendarController.deletePlannedWorkout';
import { refreshApex } from '@salesforce/apex';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

const START_YEAR = 2026;
const START_MONTH = 10;
const END_YEAR = 2027;
const END_MONTH = 1;
const TEMPLATE_A = '12-Week Recomp A';
const TEMPLATE_B = '12-Week Recomp B';
const MY_WORKOUTS_URL = '/lightning/n/My_Workouts';
const isoDate = (utc) => new Date(utc).toISOString().slice(0, 10);

export default class WorkoutCalendar extends LightningElement {
    weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    monthIndex = 0;
    sessions = [];
    plans = [];
    sessionsWire;
    plansWire;
    loading = false;
    saving = false;
    errorMessage;
    editorOpen = false;
    editorId = null;
    editorDate = '';
    editorTemplate = TEMPLATE_A;

    connectedCallback() {
        const now = new Date();
        const index = (now.getFullYear() - START_YEAR) * 12 + now.getMonth() - START_MONTH;
        this.monthIndex = index >= 0 && index <= this.maxMonthIndex ? index : 0;
    }

    get maxMonthIndex() {
        return (END_YEAR - START_YEAR) * 12 + END_MONTH - START_MONTH;
    }

    @wire(getCompletedSessions)
    wiredSessions(result) {
        this.sessionsWire = result;
        if (result.data) {
            this.sessions = result.data;
            this.errorMessage = undefined;
        } else if (result.error) {
            this.errorMessage = this.messageOf(result.error);
        }
    }

    @wire(getPlannedWorkouts)
    wiredPlans(result) {
        this.plansWire = result;
        if (result.data) {
            this.plans = result.data;
            this.errorMessage = undefined;
        } else if (result.error) {
            this.errorMessage = this.messageOf(result.error);
        }
    }

    messageOf(error) {
        return error?.body?.message || error?.message || 'Something went wrong.';
    }

    toast(title, message, variant = 'success') {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    async reload() {
        this.loading = true;
        try {
            await Promise.all([
                this.sessionsWire ? refreshApex(this.sessionsWire) : Promise.resolve(),
                this.plansWire ? refreshApex(this.plansWire) : Promise.resolve()
            ]);
        } finally {
            this.loading = false;
        }
    }

    async handleRefresh() {
        try { await this.reload(); }
        catch (e) { this.toast('Refresh failed', this.messageOf(e), 'error'); }
    }

    previousMonth() { if (this.monthIndex > 0) this.monthIndex -= 1; }
    nextMonth() { if (this.monthIndex < this.maxMonthIndex) this.monthIndex += 1; }
    get isFirstMonth() { return this.monthIndex === 0; }
    get isLastMonth() { return this.monthIndex === this.maxMonthIndex; }
    get activeYear() { return START_YEAR + Math.floor((START_MONTH + this.monthIndex) / 12); }
    get activeMonth() { return (START_MONTH + this.monthIndex) % 12; }
    get monthLabel() {
        return new Date(Date.UTC(this.activeYear, this.activeMonth, 1)).toLocaleDateString('en-US', {
            month: 'long', year: 'numeric', timeZone: 'UTC'
        });
    }

    get templateOptions() {
        return [
            { label: 'Workout A', value: TEMPLATE_A },
            { label: 'Workout B', value: TEMPLATE_B }
        ];
    }

    get editorTitle() { return this.editorId ? 'Move or change planned workout' : 'Plan a workout'; }
    get hasNoPlans() { return this.plans.length === 0; }
    get completedCount() {
        return this.sessions.filter(s => [TEMPLATE_A, TEMPLATE_B].includes(s.Workout_Template__r?.Name)).length;
    }

    get calendarCells() {
        const year = this.activeYear;
        const month = this.activeMonth;
        const firstDay = new Date(Date.UTC(year, month, 1)).getUTCDay();
        const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        const count = Math.ceil((firstDay + daysInMonth) / 7) * 7;
        const plansByDate = new Map();
        const sessionsByDate = new Map();
        for (const p of this.plans) {
            const date = p.Planned_Date__c;
            if (!plansByDate.has(date)) plansByDate.set(date, []);
            plansByDate.get(date).push({
                id: p.Id,
                title: p.Workout_Template__r?.Name === TEMPLATE_A ? 'Workout A' : 'Workout B',
                kind: p.Workout_Template__r?.Name === TEMPLATE_A ? 'a' : 'b',
                linked: !!p.Linked_Workout_Session__c
            });
        }
        for (const s of this.sessions) {
            const date = s.Workout_Date__c;
            if (!date) continue;
            if (!sessionsByDate.has(date)) sessionsByDate.set(date, []);
            sessionsByDate.get(date).push({
                id: s.Id,
                title: s.Workout_Template__r?.Name === TEMPLATE_A ? 'Workout A' :
                    s.Workout_Template__r?.Name === TEMPLATE_B ? 'Workout B' : (s.Workout_Template__r?.Name || 'Workout'),
                kind: s.Workout_Template__r?.Name === TEMPLATE_A ? 'a' :
                    s.Workout_Template__r?.Name === TEMPLATE_B ? 'b' : 'other'
            });
        }
        const now = new Date();
        return Array.from({ length: count }, (_, index) => {
            const day = index - firstDay + 1;
            if (day < 1 || day > daysInMonth) return { key: `blank-${index}`, isBlank: true, className: 'day blank' };
            const date = isoDate(Date.UTC(year, month, day));
            const planned = plansByDate.get(date) || [];
            const completed = sessionsByDate.get(date) || [];
            const isToday = day === now.getDate() && month === now.getMonth() && year === now.getFullYear();
            return {
                key: date,
                date,
                day,
                isBlank: false,
                planned: planned.map(p => ({
                    ...p,
                    cssClass: `entry plan-entry plan-${p.kind}`,
                    canEdit: !p.linked
                })),
                completed: completed.map(s => ({ ...s, cssClass: `entry completed-entry completed-${s.kind}` })),
                className: `day${isToday ? ' today' : ''}${completed.length ? ' has-completed' : ''}`
            };
        });
    }

    openNewPlan(event) {
        this.editorId = null;
        this.editorDate = event.currentTarget.dataset.date || isoDate(Date.now());
        this.editorTemplate = TEMPLATE_A;
        this.editorOpen = true;
    }

    openEditPlan(event) {
        const id = event.currentTarget.dataset.id;
        const plan = this.plans.find(p => p.Id === id);
        if (!plan) return;
        this.editorId = id;
        this.editorDate = plan.Planned_Date__c;
        this.editorTemplate = plan.Workout_Template__r?.Name || TEMPLATE_A;
        this.editorOpen = true;
    }

    handleDateChange(event) { this.editorDate = event.detail.value; }
    handleTemplateChange(event) { this.editorTemplate = event.detail.value; }
    closeEditor() { if (!this.saving) this.editorOpen = false; }

    async saveEditor() {
        if (!this.editorDate) {
            this.toast('Choose a date', 'A workout date is required.', 'error');
            return;
        }
        this.saving = true;
        try {
            await savePlannedWorkout({ planId: this.editorId, templateName: this.editorTemplate, plannedDate: this.editorDate });
            this.editorOpen = false;
            await this.reload();
            this.toast('Workout plan saved', 'You can move it again whenever you need.');
        } catch (e) {
            this.toast('Unable to save plan', this.messageOf(e), 'error');
        } finally { this.saving = false; }
    }

    async removePlan() {
        if (!this.editorId) return;
        this.saving = true;
        try {
            await deletePlannedWorkout({ planId: this.editorId });
            this.editorOpen = false;
            await this.reload();
            this.toast('Plan removed', 'Your completed workout history was not changed.');
        } catch (e) {
            this.toast('Unable to remove plan', this.messageOf(e), 'error');
        } finally { this.saving = false; }
    }

    get myWorkoutsUrl() { return MY_WORKOUTS_URL; }
}
