@IsTest
private class WorkoutCalendarControllerTest {
    @IsTest
    static void calendarReadsAndPlanLifecycle() {
        // Isolated test data. Never modifies the user's actual workout records.
        Workout_Template__c templateA = new Workout_Template__c(Name = '12-Week Recomp A');
        Workout_Template__c templateB = new Workout_Template__c(Name = '12-Week Recomp B');
        insert new List<Workout_Template__c>{ templateA, templateB };

        Date firstDay = Date.newInstance(2026, 11, 28);
        Date movedDay = Date.newInstance(2026, 11, 29);
        Test.startTest();
        System.assertEquals(0, WorkoutCalendarController.getCompletedSessions().size());
        System.assertEquals(0, WorkoutCalendarController.getPlannedWorkouts().size());

        Id plannedId = WorkoutCalendarController.savePlannedWorkout(null, '12-Week Recomp A', firstDay);
        System.assertNotEquals(null, plannedId);
        List<Workout_Plan_Entry__c> plans = WorkoutCalendarController.getPlannedWorkouts();
        System.assertEquals(1, plans.size());
        System.assertEquals(firstDay, plans[0].Planned_Date__c);
        System.assertEquals(templateA.Id, plans[0].Workout_Template__c);

        Id updatedId = WorkoutCalendarController.savePlannedWorkout(plannedId, '12-Week Recomp B', movedDay);
        System.assertEquals(plannedId, updatedId);
        plans = WorkoutCalendarController.getPlannedWorkouts();
        System.assertEquals(1, plans.size());
        System.assertEquals(movedDay, plans[0].Planned_Date__c);
        System.assertEquals(templateB.Id, plans[0].Workout_Template__c);

        WorkoutCalendarController.deletePlannedWorkout(plannedId);
        System.assertEquals(0, WorkoutCalendarController.getPlannedWorkouts().size());
        Test.stopTest();
    }

    @IsTest
    static void rejectsBadInputs() {
        Boolean caught = false;
        try {
            WorkoutCalendarController.savePlannedWorkout(null, '12-Week Recomp A', null);
        } catch (AuraHandledException ex) { caught = true; }
        System.assert(caught, 'Missing workout date must be rejected');

        caught = false;
        try {
            WorkoutCalendarController.savePlannedWorkout(null, 'Invalid', Date.today());
        } catch (AuraHandledException ex) { caught = true; }
        System.assert(caught, 'Unknown template must be rejected');

        caught = false;
        try {
            WorkoutCalendarController.savePlannedWorkout(null, '12-Week Recomp A', Date.today());
        } catch (AuraHandledException ex) { caught = true; }
        System.assert(caught, 'Missing matching template must be rejected');

        caught = false;
        try {
            WorkoutCalendarController.deletePlannedWorkout(null);
        } catch (AuraHandledException ex) { caught = true; }
        System.assert(caught, 'Missing plan ID must be rejected');
    }
}
