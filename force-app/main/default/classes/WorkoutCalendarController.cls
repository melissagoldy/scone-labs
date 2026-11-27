public with sharing class WorkoutCalendarController {
    @AuraEnabled(cacheable=true)
    public static List<Workout_Session__c> getCompletedSessions() {
        return [
            SELECT Id, Name, Workout_Date__c, Workout_Status__c, Workout_Template__r.Name
            FROM Workout_Session__c
            WHERE OwnerId = :UserInfo.getUserId()
              AND Workout_Status__c = 'Completed'
              AND Workout_Date__c != null
            ORDER BY Workout_Date__c ASC
            LIMIT 2000
        ];
    }

    @AuraEnabled(cacheable=true)
    public static List<Workout_Plan_Entry__c> getPlannedWorkouts() {
        return [
            SELECT Id, Planned_Date__c, Workout_Template__c,
                   Workout_Template__r.Name, Linked_Workout_Session__c
            FROM Workout_Plan_Entry__c
            WHERE OwnerId = :UserInfo.getUserId()
            ORDER BY Planned_Date__c ASC, CreatedDate ASC
            LIMIT 2000
        ];
    }

    @AuraEnabled
    public static Id savePlannedWorkout(Id planId, String templateName, Date plannedDate) {
        if (plannedDate == null) {
            throw new AuraHandledException('Please choose a workout date.');
        }
        if (templateName != '12-Week Recomp A' && templateName != '12-Week Recomp B') {
            throw new AuraHandledException('Choose Workout A or Workout B.');
        }
        List<Workout_Template__c> templates = [
            SELECT Id FROM Workout_Template__c
            WHERE Name = :templateName LIMIT 1
        ];
        if (templates.isEmpty()) {
            throw new AuraHandledException('Workout template not found: ' + templateName);
        }
        Workout_Plan_Entry__c entry;
        if (planId == null) {
            entry = new Workout_Plan_Entry__c();
        } else {
            List<Workout_Plan_Entry__c> owned = [
                SELECT Id, Linked_Workout_Session__c FROM Workout_Plan_Entry__c
                WHERE Id = :planId AND OwnerId = :UserInfo.getUserId() LIMIT 1
            ];
            if (owned.isEmpty()) throw new AuraHandledException('Plan entry not found.');
            entry = owned[0];
            if (entry.Linked_Workout_Session__c != null) {
                throw new AuraHandledException('A linked workout cannot be moved here.');
            }
        }
        entry.Planned_Date__c = plannedDate;
        entry.Workout_Template__c = templates[0].Id;
        upsert entry;
        return entry.Id;
    }

    @AuraEnabled
    public static void deletePlannedWorkout(Id planId) {
        if (planId == null) throw new AuraHandledException('Missing plan entry.');
        List<Workout_Plan_Entry__c> owned = [
            SELECT Id, Linked_Workout_Session__c FROM Workout_Plan_Entry__c
            WHERE Id = :planId AND OwnerId = :UserInfo.getUserId() LIMIT 1
        ];
        if (owned.isEmpty()) throw new AuraHandledException('Plan entry not found.');
        if (owned[0].Linked_Workout_Session__c != null) {
            throw new AuraHandledException('A linked workout cannot be removed here.');
        }
        delete owned;
    }
}
